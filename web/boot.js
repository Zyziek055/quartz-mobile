// Classic script. Quartz's component bundle reads fetchData as a global.
window.quartzStaticUrl = new URL(".", document.currentScript.src).href
const fetchData = fetch(new URL("contentIndex.json", window.quartzStaticUrl)).then((r) => r.json())
try {
  if (!localStorage.getItem("theme")) localStorage.setItem("theme", "dark")
} catch {}
