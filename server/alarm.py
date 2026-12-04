"""Alarm clock: rings every day at data/alarm.json's time while it's on, by playing a sound on a
Home Assistant speaker over HA's REST API. The dashboard reads and sets it through /api/alarm.

Ringing ends on stop(), when the speaker stops by itself, or after RING_MAX; snooze() rings again
after ALARM.SNOOZE minutes. A sound that hasn't started after START_TIMEOUT falls back to the first one.
"""

import json
import os
import re
import threading
import time
import urllib.request
from pathlib import Path

RING_MAX = 30 * 60
START_TIMEOUT = 20
PREVIEW = 10
TICK = 2

# Same defaults as the ALARM.* settings in core/settings.js: the panel only saves what differs
DEFAULTS = {
    "ALARM.ENABLED": True,
    "ALARM.PLAYER": "",
    "ALARM.VOLUME": 0.3,
    "ALARM.FALLBACK": True,
    "ALARM.SNOOZE": 9,
    "ALARM.SOUNDS": [
        {"name": "Radio", "icon": "radio", "media": "https://liveradio.swr.de/sw282p3/swr3/play.mp3", "shuffle": False}
    ],
}


def read_config(data: Path) -> dict:
    """DEFAULTS, then the panel's settings (HA_URL and TOKEN among them)."""
    config = dict(DEFAULTS)
    try:
        saved = json.loads((data / "settings.json").read_text("utf-8"))
        config.update(saved if isinstance(saved, dict) else {})
    except (FileNotFoundError, ValueError):
        pass
    return config


class HomeAssistant:
    def __init__(self, url: str, token: str):
        self.url = url.rstrip("/")
        self.token = token

    def _call(self, method: str, path: str, body=None):
        req = urllib.request.Request(
            self.url + path,
            data=None if body is None else json.dumps(body).encode(),
            method=method,
            headers={"Authorization": f"Bearer {self.token}", "Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=10) as res:
            return json.loads(res.read() or "null")

    def state(self, entity_id: str) -> dict:
        return self._call("GET", f"/api/states/{entity_id}")

    def service(self, domain: str, service: str, data: dict) -> None:
        self._call("POST", f"/api/services/{domain}/{service}", data)


class Alarm:
    def __init__(self, data: Path, config, connect=HomeAssistant, now=time.time, log=print):
        self.file = data / "alarm.json"
        self.config = config  # () -> dict, read on every use so panel changes apply at once
        self.connect = connect  # (url, token) -> HomeAssistant
        self.now = now
        self.log = log
        self.lock = threading.Lock()
        self.ringing = None  # while ringing: {"since", "sound", "playing", "fell_back"}
        self.snooze_until = None
        self.last_ring = None  # "YYYY-MM-DD HH:MM" it last rang for, so a minute rings once
        self.preview_timer = None

    # ---------- state ----------
    def load(self) -> dict:
        try:
            values = json.loads(self.file.read_text("utf-8"))
        except (FileNotFoundError, ValueError):
            values = {}
        return {"time": "07:00", "on": False, "sound": "", **(values if isinstance(values, dict) else {})}

    def update(self, changes: dict) -> dict:
        """Sets time ("HH:MM"), on (bool) and/or sound (str); anything else is refused."""
        clean = {}
        if "time" in changes:
            if not isinstance(changes["time"], str) or not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", changes["time"]):
                raise ValueError("time must be HH:MM")
            clean["time"] = changes["time"]
        if "on" in changes:
            if not isinstance(changes["on"], bool):
                raise ValueError("on must be true or false")
            clean["on"] = changes["on"]
        if "sound" in changes:
            if not isinstance(changes["sound"], str):
                raise ValueError("sound must be a string")
            clean["sound"] = changes["sound"]
        with self.lock:
            values = {**self.load(), **clean}
            tmp = self.file.with_suffix(".tmp")
            tmp.write_text(json.dumps(values), "utf-8")
            os.replace(tmp, self.file)
            if clean.get("on") is False:
                self.snooze_until = None
        return self.status()

    def status(self) -> dict:
        return {
            **self.load(),
            "ringing": bool(self.ringing),
            "ringing_sound": self.ringing and self.ringing["sound"]["name"],
            "snoozed_until": self.snooze_until,
        }

    # ---------- ringing ----------
    def _ha(self, config):
        if not config.get("HA_URL") or not config.get("TOKEN") or not config.get("ALARM.PLAYER"):
            return None
        return self.connect(config["HA_URL"], config["TOKEN"])

    def _sound(self, config, name):
        sounds = config.get("ALARM.SOUNDS") or []
        return next((s for s in sounds if s.get("name") == name), sounds[0] if sounds else None)

    def _play(self, config, sound) -> None:
        ha, player = self._ha(config), config["ALARM.PLAYER"]
        try:
            ha.service("media_player", "volume_set", {"entity_id": player, "volume_level": config["ALARM.VOLUME"]})
        except Exception as error:  # not every speaker takes a volume; play anyway
            self.log(f"alarm: volume on {player} failed: {error}")
        try:
            ha.service("media_player", "shuffle_set", {"entity_id": player, "shuffle": bool(sound.get("shuffle"))})
        except Exception as error:  # nor shuffle (a radio stream has nothing to shuffle)
            self.log(f"alarm: shuffle on {player} failed: {error}")
        # A Music Assistant player takes its own play_media, which resolves e.g. Apple Music links
        if "mass_player_type" in (ha.state(player).get("attributes") or {}):
            ha.service("music_assistant", "play_media", {"entity_id": player, "media_id": sound["media"], "enqueue": "replace"})
        else:
            ha.service(
                "media_player",
                "play_media",
                {"entity_id": player, "media_content_type": sound.get("type") or "music", "media_content_id": sound["media"]},
            )

    def _start(self, config) -> None:
        sound = self._sound(config, self.load()["sound"])
        self.ringing = {"since": self.now(), "sound": sound or {"name": ""}, "playing": False, "fell_back": False}
        self.snooze_until = None
        if not sound or not self._ha(config):
            return self.log("alarm: ringing without sound (no speaker, sound, HA URL or token set)")
        try:
            self._play(config, sound)
        except Exception as error:
            self.log(f"alarm: playing {sound['name']} failed: {error}")

    def _end(self, stop_speaker: bool) -> None:
        config = self.config()
        ha = self._ha(config)
        self.ringing = None
        if stop_speaker and ha:
            try:
                ha.service("media_player", "media_stop", {"entity_id": config["ALARM.PLAYER"]})
            except Exception as error:
                self.log(f"alarm: stopping the speaker failed: {error}")

    def preview(self, changes: dict) -> None:
        """Plays the alarm's sound for PREVIEW seconds with the panel's not yet saved ALARM.PLAYER,
        ALARM.VOLUME and ALARM.SOUNDS, so you hear how loud it'll be."""
        player, volume, sounds = changes.get("ALARM.PLAYER"), changes.get("ALARM.VOLUME"), changes.get("ALARM.SOUNDS")
        if not isinstance(player, str) or not player.startswith("media_player."):
            raise ValueError("ALARM.PLAYER must be a media_player")
        if not isinstance(volume, (int, float)) or not 0 <= volume <= 1:
            raise ValueError("ALARM.VOLUME must be 0 to 1")
        if not isinstance(sounds, list) or not all(isinstance(s, dict) and isinstance(s.get("media"), str) for s in sounds):
            raise ValueError("ALARM.SOUNDS must be a list of sounds")
        config = {**self.config(), "ALARM.PLAYER": player, "ALARM.VOLUME": volume, "ALARM.SOUNDS": sounds}
        with self.lock:
            if self.ringing:
                raise ValueError("the alarm is ringing")
            sound, ha = self._sound(config, self.load()["sound"]), self._ha(config)
            if not sound or not ha:
                raise ValueError("needs a sound, and the HA URL and token saved")
            self.stop_preview()
            self._play(config, sound)
            self.preview_timer = threading.Timer(PREVIEW, self.stop_preview, [player])
            self.preview_timer.start()

    def stop_preview(self, player: str | None = None) -> None:
        if self.preview_timer:
            self.preview_timer.cancel()
        self.preview_timer = None
        config = self.config()
        if player and not self.ringing and (ha := self._ha({**config, "ALARM.PLAYER": player})):
            try:
                ha.service("media_player", "media_stop", {"entity_id": player})
            except Exception as error:
                self.log(f"alarm: stopping the preview failed: {error}")

    def stop(self) -> dict:
        with self.lock:
            self.snooze_until = None
            if self.ringing:
                self._end(stop_speaker=True)
        return self.status()

    def snooze(self) -> dict:
        with self.lock:
            if self.ringing:
                self._end(stop_speaker=True)
                self.snooze_until = self.now() + self.config()["ALARM.SNOOZE"] * 60
        return self.status()

    def tick(self) -> None:
        with self.lock:
            config = self.config()
            if not config.get("ALARM.ENABLED"):
                return
            now = self.now()
            if not self.ringing:
                values = self.load()
                minute = time.strftime("%Y-%m-%d %H:%M", time.localtime(now))
                due_today = values["on"] and minute.endswith(values["time"]) and minute != self.last_ring
                if due_today:
                    self.last_ring = minute
                if due_today or (self.snooze_until and now >= self.snooze_until):
                    self._start(config)
                return
            ring = self.ringing
            if now - ring["since"] >= RING_MAX:
                return self._end(stop_speaker=True)
            ha = self._ha(config)
            if not ha or not ring["sound"].get("media"):
                return
            try:
                playing = ha.state(config["ALARM.PLAYER"]).get("state") == "playing"
            except Exception as error:
                return self.log(f"alarm: reading the speaker failed: {error}")
            if playing:
                ring["playing"] = True
            elif ring["playing"]:
                self._end(stop_speaker=False)  # the speaker stopped by itself
            elif now - ring["since"] >= START_TIMEOUT and config.get("ALARM.FALLBACK") and not ring["fell_back"]:
                ring["fell_back"] = True
                first = (config.get("ALARM.SOUNDS") or [None])[0]
                if first and first.get("name") != ring["sound"].get("name"):
                    self.log(f"alarm: {ring['sound']['name']} didn't start, playing {first['name']}")
                    try:
                        self._play(config, first)
                    except Exception as error:
                        self.log(f"alarm: playing {first['name']} failed: {error}")
