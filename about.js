// about.js: runs in the About window's own Renderer process.
// It cannot read the main window's variables, so it asks the Main Process via preload.
window.zeroAPI.getStats().then((stats) => {
  document.querySelector('#version').textContent = stats.version
  document.querySelector('#scans').textContent = stats.scans
  document.querySelector('#dataPath').textContent = stats.dataPath
})

document.querySelector('#closeBtn').addEventListener('click', () => window.close())
