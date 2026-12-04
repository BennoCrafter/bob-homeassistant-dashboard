"""python3 -m unittest discover server/tests"""

import json
import sys
import tempfile
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))  # server/
import alarm  # noqa: E402

SOUNDS = [
    {"name": "Radio", "type": "music", "media": "http://radio"},
    {"name": "Waves", "media": "http://waves", "shuffle": True},
]


class FakeHA:
    def __init__(self):
        self.calls = []
        self.player = {"state": "idle", "attributes": {}}

    def state(self, entity_id):
        return self.player

    def service(self, domain, service, data):
        self.calls.append((domain, service, data))


class AlarmTest(unittest.TestCase):
    def setUp(self):
        self.data = Path(tempfile.mkdtemp())
        self.ha = FakeHA()
        self.clock = time.mktime((2026, 12, 2, 6, 59, 0, 0, 0, -1))  # local 06:59
        self.config = {
            **alarm.DEFAULTS,
            "HA_URL": "http://ha",
            "TOKEN": "t",
            "ALARM.PLAYER": "media_player.bed",
            "ALARM.SOUNDS": SOUNDS,
        }
        self.alarm = alarm.Alarm(self.data, lambda: self.config, lambda url, token: self.ha, lambda: self.clock, log=lambda m: None)
        self.alarm.update({"time": "07:00", "on": True, "sound": "Waves"})

    def at(self, seconds):
        self.clock += seconds
        self.alarm.tick()

    def plays(self):
        return [c[2].get("media_content_id") or c[2].get("media_id") for c in self.ha.calls if c[1] == "play_media"]

    def test_rings_at_the_time_once_per_day(self):
        self.at(0)
        self.assertFalse(self.alarm.status()["ringing"])
        self.at(60)  # 07:00
        self.assertTrue(self.alarm.status()["ringing"])
        self.assertEqual(self.plays(), ["http://waves"])
        self.assertIn(("media_player", "volume_set", {"entity_id": "media_player.bed", "volume_level": 0.3}), self.ha.calls)
        self.alarm.stop()
        self.at(2)  # still 07:00: doesn't ring again
        self.assertFalse(self.alarm.status()["ringing"])
        self.at(24 * 3600)  # next day 07:00
        self.assertTrue(self.alarm.status()["ringing"])

    def test_shuffle_per_sound(self):
        self.at(60)
        self.assertIn(("media_player", "shuffle_set", {"entity_id": "media_player.bed", "shuffle": True}), self.ha.calls)
        self.at(alarm.START_TIMEOUT)  # fallback to Radio, which doesn't shuffle
        self.assertEqual(self.ha.calls[-2][1:], ("shuffle_set", {"entity_id": "media_player.bed", "shuffle": False}))

    def test_off_never_rings(self):
        self.alarm.update({"on": False})
        self.at(60)
        self.assertFalse(self.alarm.status()["ringing"])

    def test_speaker_stopping_by_itself_ends_ringing(self):
        self.at(60)
        self.ha.player = {"state": "playing", "attributes": {}}
        self.at(2)
        self.ha.player = {"state": "idle", "attributes": {}}
        self.at(2)
        self.assertFalse(self.alarm.status()["ringing"])
        self.assertNotIn("media_stop", [c[1] for c in self.ha.calls])

    def test_falls_back_to_first_sound(self):
        self.at(60)
        self.at(alarm.START_TIMEOUT)
        self.assertEqual(self.plays(), ["http://waves", "http://radio"])
        self.at(alarm.START_TIMEOUT)  # only once
        self.assertEqual(len(self.plays()), 2)

    def test_no_fallback_when_off(self):
        self.config["ALARM.FALLBACK"] = False
        self.at(60)
        self.at(alarm.START_TIMEOUT)
        self.assertEqual(self.plays(), ["http://waves"])

    def test_ends_after_ring_max(self):
        self.at(60)
        self.ha.player = {"state": "playing", "attributes": {}}
        self.at(alarm.RING_MAX)
        self.assertFalse(self.alarm.status()["ringing"])
        self.assertEqual(self.ha.calls[-1][:2], ("media_player", "media_stop"))

    def test_snooze_rings_again(self):
        self.at(60)
        self.alarm.snooze()
        self.assertFalse(self.alarm.status()["ringing"])
        self.at(9 * 60 - 10)
        self.assertFalse(self.alarm.status()["ringing"])
        self.at(10)
        self.assertTrue(self.alarm.status()["ringing"])
        self.assertEqual(self.plays(), ["http://waves", "http://waves"])

    def test_snooze_length_setting(self):
        self.config["ALARM.SNOOZE"] = 2
        self.at(60)
        self.alarm.snooze()
        self.at(2 * 60)
        self.assertTrue(self.alarm.status()["ringing"])

    def test_preview_plays_with_unsaved_settings(self):
        self.alarm.preview({"ALARM.PLAYER": "media_player.kitchen", "ALARM.VOLUME": 0.8, "ALARM.SOUNDS": SOUNDS})
        self.assertIn(("media_player", "volume_set", {"entity_id": "media_player.kitchen", "volume_level": 0.8}), self.ha.calls)
        self.assertEqual(self.plays(), ["http://waves"])  # the alarm's sound
        self.alarm.stop_preview("media_player.kitchen")
        self.assertEqual(self.ha.calls[-1], ("media_player", "media_stop", {"entity_id": "media_player.kitchen"}))
        with self.assertRaises(ValueError):
            self.alarm.preview({"ALARM.PLAYER": "light.x", "ALARM.VOLUME": 0.5, "ALARM.SOUNDS": SOUNDS})

    def test_switching_off_cancels_snooze(self):
        self.at(60)
        self.alarm.snooze()
        self.alarm.update({"on": False})
        self.at(9 * 60)
        self.assertFalse(self.alarm.status()["ringing"])

    def test_music_assistant_player(self):
        self.ha.player = {"state": "idle", "attributes": {"mass_player_type": "player"}}
        self.at(60)
        self.assertIn(("music_assistant", "play_media", {"entity_id": "media_player.bed", "media_id": "http://waves", "enqueue": "replace"}), self.ha.calls)

    def test_rings_silently_without_speaker(self):
        self.config["ALARM.PLAYER"] = ""
        self.at(60)
        self.assertTrue(self.alarm.status()["ringing"])
        self.assertEqual(self.ha.calls, [])

    def test_update_validates(self):
        for bad in ({"time": "7:00"}, {"time": "24:00"}, {"on": "yes"}, {"sound": 3}):
            with self.assertRaises(ValueError):
                self.alarm.update(bad)
        self.assertEqual(json.loads((self.data / "alarm.json").read_text())["time"], "07:00")

    def test_read_config(self):
        (self.data / "settings.json").write_text(json.dumps({"HA_URL": "http://ha:8123", "TOKEN": "t", "ALARM.VOLUME": 0.5}))
        config = alarm.read_config(self.data)
        self.assertEqual((config["HA_URL"], config["TOKEN"], config["ALARM.VOLUME"]), ("http://ha:8123", "t", 0.5))
        self.assertEqual(config["ALARM.FALLBACK"], True)  # a default


if __name__ == "__main__":
    unittest.main()
