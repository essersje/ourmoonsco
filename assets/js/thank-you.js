/* Thank-you page: show their print, and link to the moon reading PDF for this order. */
(function () {
  function run() {
    // Their print, from the design saved on this device.
    var M = window.OMMoons, wrap = document.getElementById('ty-print-wrap');
    try {
      var d = M && M.loadDesign();
      if (d && d.fields && d.fields.a && window.Astronomy && window.OM_CITIES) {
        M.renderPrint(document.getElementById('ty-print'), M.build(d.fields), d.theme, d.fields.words, true, 'ty');
        wrap.hidden = false;
      }
    } catch (e) {}
    // The moon reading PDF for this order.
    var id = new URLSearchParams(location.search).get('session_id');
    var box = document.getElementById('reading-box');
    if (!box || !id || !/^cs_[A-Za-z0-9_]+$/.test(id)) return;
    var base = '/api/reading?session_id=' + encodeURIComponent(id);
    document.getElementById('reading-view').href = base;
    document.getElementById('reading-download').href = base + '&download=1';
    box.hidden = false;
  }
  if (document.readyState === 'complete') run(); else window.addEventListener('load', run);
})();
