// Görgetésre induló belépési animáció a publikált oldalakon (külső fájl: a CSP nem enged inline szkriptet).
// Az elemek csak akkor rejtettek (.pb-reveal), ha ez a szkript lefutott és az animáció megengedett; így JavaScript
// nélkül, hiba esetén és csökkentett mozgásnál minden tartalom azonnal látható. Az elemek egyszer animálódnak.
(function () {
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced || !('IntersectionObserver' in window)) return

  var root = document.documentElement
  root.classList.add('pb-reveal')

  function observe() {
    var targets = document.querySelectorAll('.anim--scroll')
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return
          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        })
      },
      // Küszöb nélkül, alsó peremmel: a nagyon magas elem is megjelenik, amint a képernyő aljához ér.
      { rootMargin: '0px 0px -10% 0px' },
    )
    targets.forEach(function (target) {
      observer.observe(target)
    })
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', observe)
  else observe()
})()
