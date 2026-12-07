/* The source type belongs to an individual artifact. A URL, a working iframe
   or a sibling capture is insufficient to infer it. */
(() => {
  const mediaTypes = {
    reference: ['reference', '#reference-frame'],
    layout: ['image', '.map-picture img'],
    recording: ['recording', '.clip video']
  };
  const kinds = {
    online: ['Live website', '官网在线'],
    'source-replay': ['Original source replay', '原站源码回放'],
    independent: ['Independently authored', '独立制作'],
    unknown: ['Origin unverified', '来源待核实']
  };
  const text = value => typeof value === 'string' ? value.trim() : '';

  function recordFor(config, scene, side, type) {
    for (const item of [side, scene, config]) {
      const records = item?.provenance;
      if (records && Object.hasOwn(records, type)) return records[type] || {};
    }
    return {};
  }

  function websiteURL(value) {
    try {
      const url = new URL(value);
      return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
    } catch {
      return '';
    }
  }

  function render({media, config, scene, side, view, viewport}) {
    const spec = mediaTypes[view];
    if (!spec || !media.querySelector(spec[1])) return;
    const record = recordFor(config, scene, side, spec[0]);
    const zh = /^zh/i.test(config.lang || 'en');
    const tr = (en, cn) => zh ? cn : en;
    const kind = Object.hasOwn(kinds, record.kind) ? record.kind : 'unknown';
    let name = kinds[kind][zh ? 1 : 0];
    if (kind === 'online' && view !== 'reference') name = tr('Captured on the live website', '官网实拍');
    const caption = document.createElement('div');
    caption.className = 'map-caption evidence-origin';
    caption.dataset.evidenceKind = kind;
    const line = document.createElement('p');
    const label = document.createElement('strong');
    label.textContent = name;
    line.append(label);
    function field(value) { if (text(value)) line.append(' · ' + text(value)); }
    if (text(record.observedAt)) field(tr('Website observed ', '官网观察 ') + record.observedAt);
    if (text(record.capturedAt)) {
      const dates = {layout: tr('Image captured ', '截图日期 '), recording: tr('Recorded ', '录制日期 '), reference: tr('Version prepared ', '版本制作 ')};
      field(dates[view] + record.capturedAt);
    }
    const hasCaptureSize = Array.isArray(record.viewport) && record.viewport.length === 2
      && record.viewport.every(n => Number.isInteger(n) && n > 0);
    const size = hasCaptureSize ? record.viewport : viewport;
    if (size) field((hasCaptureSize ? tr('Captured viewport ', '采样视口 ') : tr('Preview viewport ', '预览视口 ')) + size.join(' × ') + ' CSS px');
    if (text(record.variant)) field(tr('Version ', '版本 ') + record.variant);
    field(record.basis);
    field(record.limits);
    const url = websiteURL(record.sourceUrl);
    if (url) {
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = tr('Source page ↗', '来源页面 ↗');
      line.append(' · ', link);
    }
    caption.append(line);
    media.prepend(caption);
  }

  window.pageStudyEvidence = {render};
})();
