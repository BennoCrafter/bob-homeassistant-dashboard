// The UI language, from CONFIG.LOCALE ("de-DE" -> de); the texts are in lang/*.js.
// Dates and times are formatted by Intl with LOCALE itself.
const { LANG, i18n, i18nFor, langOf, languageRequestUrl } = (() => {
  // A language's texts over English, so a key it lacks still shows something
  function merge(base, over) {
    const out = { ...base };
    for (const [key, value] of Object.entries(over))
      out[key] = value?.constructor === Object && base[key]?.constructor === Object ? merge(base[key], value) : value;
    return out;
  }
  const i18nFor = (lang) => merge(LANGS.en, LANGS[lang] || {});
  const langOf = (locale) => {
    const code = (locale || "en").slice(0, 2);
    return LANGS[code] ? code : "en";
  };
  const lang = langOf(CONFIG.LOCALE);
  // A new GitHub issue asking for a language (the repo from package.json), for the setup's "+" card;
  // `texts`: the page's choose texts (issueTitle, issueBody), so it's written in the language shown
  let repo;
  const languageRequestUrl = (texts) =>
    (repo ||= fetch("/package.json")
      .then((res) => res.json())
      .then((pkg) => pkg.repository.url.replace(/^git\+/, "").replace(/\.git$/, ""))).then(
      (url) =>
        `${url}/issues/new?title=${encodeURIComponent(texts.issueTitle)}&body=${encodeURIComponent(texts.issueBody)}`,
    );
  return { LANG: lang, i18n: i18nFor(lang), i18nFor, langOf, languageRequestUrl };
})();
