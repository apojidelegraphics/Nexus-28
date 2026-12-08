/* Generated from the Nexus '28 Mac app by scripts/sync-companion.js — edit the original, not this copy. */
window.nxCopy = window.nxCopy || (t => Promise.resolve(window.nexus?.copyText ? window.nexus.copyText(t) : navigator.clipboard.writeText(t)));   // 3.13: copy that works in the app (and in N28C)
// Interactive widgets for @features (v1.5). The model writes a fenced ```nexus-… JSON block; this turns it into a widget.
//   NexusWidgets.enhance(bodyEl, message, ctx)  ctx: { api, convId, onAsk(text), live }  (live = still streaming → no widgets yet)
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inl = s => esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');

  function parseJSON(src) {
    const t = String(src || '').trim();
    const tries = [t, t.replace(/[“”]/g, '"').replace(/[‘’]/g, "'"), t.replace(/,\s*([}\]])/g, '$1'), t.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, '$1')];
    const obj = t.replace(/[“”]/g, '"').match(/[[{][\s\S]*[\]}]/);
    if (obj) tries.push(obj[0], obj[0].replace(/,\s*([}\]])/g, '$1'));
    for (const x of tries) { try { return JSON.parse(x); } catch {} }
    return null;
  }
  const arr = v => Array.isArray(v) ? v : [];

  // ---------- Charts (plain SVG, theme colors)
  const PAL = ['var(--accent)', '#5ce1ff', '#ffb547', '#ff6b9a', '#a98bff', '#7dffcf', '#ffd36b'];
  function chart(d) {
    const labels = arr(d.labels).map(String).slice(0, 24);
    const series = arr(d.series).map(s => ({ name: String(s?.name || ''), data: arr(s?.data).map(Number).slice(0, labels.length || 24) })).filter(s => s.data.some(Number.isFinite)).slice(0, 5);
    if (!series.length) return null;
    const W = 440, H = 220, L = 38, B = 40, T = 14, R = 10;
    const type = ['bar', 'line', 'pie'].includes(d.type) ? d.type : 'bar';
    let svg = '';
    if (type === 'pie') {
      const vals = series[0].data.map(v => Math.max(0, v || 0)); const sum = vals.reduce((a, b) => a + b, 0) || 1;
      let a0 = -Math.PI / 2; const cx = 110, cy = 110, r = 90;
      vals.forEach((v, i) => {
        const a1 = a0 + (v / sum) * Math.PI * 2, big = a1 - a0 > Math.PI ? 1 : 0;
        const p = (a) => `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
        svg += vals.length === 1 ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${PAL[0]}"/>` : `<path d="M${cx},${cy} L${p(a0)} A${r},${r} 0 ${big} 1 ${p(a1)} Z" fill="${PAL[i % PAL.length]}" opacity=".88"/>`;
        svg += `<rect x="236" y="${16 + i * 22}" width="10" height="10" rx="2" fill="${PAL[i % PAL.length]}"/><text x="252" y="${25 + i * 22}" class="cl">${esc((labels[i] || '').slice(0, 22))} · ${Math.round(v / sum * 100)}%</text>`;
        a0 = a1;
      });
    } else {
      const all = series.flatMap(s => s.data).filter(Number.isFinite);
      const max = Math.max(0, ...all), min = Math.min(0, ...all), span = max - min || 1;
      const y = v => T + (H - T - B) * (1 - (v - min) / span);
      const n = Math.max(labels.length, ...series.map(s => s.data.length));
      const step = (W - L - R) / Math.max(1, n);
      for (let g = 0; g <= 4; g++) { const v = min + span * g / 4; svg += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${L - 4}" y="${y(v) + 3}" class="ax" text-anchor="end">${+v.toFixed(span < 10 ? 1 : 0)}</text>`; }
      series.forEach((s, si) => {
        if (type === 'bar') {
          const bw = step * .8 / series.length;
          s.data.forEach((v, i) => { if (!Number.isFinite(v)) return; const x = L + i * step + step * .1 + si * bw; svg += `<rect x="${x}" y="${Math.min(y(v), y(0))}" width="${Math.max(1, bw - 2)}" height="${Math.abs(y(0) - y(v))}" rx="2" fill="${PAL[si % PAL.length]}" opacity=".9"><title>${esc(s.name)} ${esc(labels[i] || '')}: ${v}</title></rect>`; });
        } else {
          const pts = s.data.map((v, i) => Number.isFinite(v) ? `${L + i * step + step / 2},${y(v)}` : null).filter(Boolean);
          svg += `<polyline points="${pts.join(' ')}" fill="none" stroke="${PAL[si % PAL.length]}" stroke-width="2.2"/>` + pts.map(p => `<circle cx="${p.split(',')[0]}" cy="${p.split(',')[1]}" r="3" fill="${PAL[si % PAL.length]}"/>`).join('');
        }
      });
      labels.forEach((l, i) => { svg += `<text x="${L + i * step + step / 2}" y="${H - B + 14}" class="ax" text-anchor="middle">${esc(l.slice(0, Math.max(4, Math.floor(step / 6))))}</text>`; });
    }
    const legend = type !== 'pie' && series.length > 1 ? `<div class="w-legend">${series.map((s, i) => `<span><i style="background:${PAL[i % PAL.length]}"></i>${esc(s.name)}</span>`).join('')}</div>` : '';
    return `<div class="w-head">📊 ${esc(d.title || 'Chart')}</div><svg viewBox="0 0 ${W} ${H}" class="w-chart">${svg}</svg>${legend}`;
  }

  const BUILD = {
    // StudyMode
    quiz(d, st, save, ctx) {
      const qs = arr(d.questions).filter(q => q && q.q && arr(q.choices).length >= 2).slice(0, 10);
      if (!qs.length) return null;
      const el = document.createElement('div');
      const answers = { ...(st || {}) };
      const draw = () => {
        const done = qs.filter((_, i) => answers[i] !== undefined && answers[i] !== null).length;
        const right = qs.filter((q, i) => answers[i] === +q.answer).length;
        el.innerHTML = `<div class="w-head">📝 ${esc(d.title || 'Quick quiz')}<span class="w-score">${done ? `${right}/${done}${done === qs.length ? ' · ' + (right === qs.length ? 'Perfect!' : right / qs.length >= .6 ? 'Nice!' : 'Keep practicing') : ''}` : `${qs.length} questions`}</span></div>` +
          qs.map((q, i) => `<div class="qz-q"><b>${i + 1}. ${inl(q.q)}</b><div class="qz-c">${arr(q.choices).map((c, j) => {
            const a = answers[i]; const cls = a === undefined ? '' : j === +q.answer ? 'right' : j === a ? 'wrong' : 'dim';
            return `<button data-q="${i}" data-c="${j}" class="${cls}" ${a !== undefined ? 'disabled' : ''}>${String.fromCharCode(65 + j)}. ${inl(c)}</button>`; }).join('')}</div>
            ${answers[i] !== undefined && q.why ? `<div class="qz-why">${answers[i] === +q.answer ? '✓' : '✗'} ${inl(q.why)}</div>` : ''}</div>`).join('') +
          (done ? `<div class="w-actions"><button data-reset>Retry</button>${done === qs.length && right < done && ctx.api?.study ? `<button data-missed ${answers._saved ? 'disabled' : ''}>${answers._saved ? '✓ Saved to your study deck' : '📚 Save the ones I missed as flashcards'}</button>` : ''}</div>` : '');
      };
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-q]');
        if (b) { answers[b.dataset.q] = +b.dataset.c; save({ ...answers }); draw(); }
        if (e.target.closest('[data-reset]')) { for (const k in answers) delete answers[k]; save({}); draw(); }
        const mb = e.target.closest('[data-missed]');
        if (mb) {
          mb.disabled = true;
          const missed = qs.filter((q, i) => answers[i] !== undefined && answers[i] !== +q.answer).map(q => ({ front: q.q, back: `${arr(q.choices)[+q.answer]}${q.why ? ' — ' + q.why : ''}` }));
          ctx.api.study.addCards({ name: d.title || 'Quiz review' }, missed).then(r => { if (r.ok) { answers._saved = true; save({ ...answers }); draw(); } else { mb.disabled = false; mb.textContent = r.error; } });
        }
      });
      draw(); return el;
    },
    // Magyk
    flashcards(d, st, save, ctx) {
      const cards = arr(d.cards).filter(c => c && c.front).slice(0, 30);
      if (!cards.length) return null;
      st = Array.isArray(st) ? { known: st } : (st || {});
      const known = new Set(arr(st.known));
      const el = document.createElement('div');
      const draw = () => {
        el.innerHTML = `<div class="w-head">🃏 ${esc(d.title || 'Flashcards')}<span class="w-score">${known.size}/${cards.length} known</span></div><div class="fc-grid">` +
          cards.map((c, i) => `<div class="fc ${known.has(i) ? 'known' : ''}" data-i="${i}"><div class="fc-in"><div class="fc-f">${inl(c.front)}</div><div class="fc-b">${inl(c.back)}</div></div><button class="fc-k" data-k="${i}" title="Mark as known">${known.has(i) ? '★' : '☆'}</button></div>`).join('') +
          `</div><div class="w-actions">${ctx.api?.study ? `<button data-deck ${st?.saved ? 'disabled' : ''}>${st?.saved ? '✓ Saved to “' + esc(st.saved) + '”' : '📚 Save to a study deck'}</button>` : ''}<span class="w-note">Click a card to flip it · ☆ marks it as known</span></div>`;
      };
      el.addEventListener('click', e => {
        const k = e.target.closest('[data-k]');
        if (k) { e.stopPropagation(); const i = +k.dataset.k; known.has(i) ? known.delete(i) : known.add(i); st = { ...st, known: [...known] }; save(st); return draw(); }
        const dk = e.target.closest('[data-deck]');
        if (dk) {
          dk.disabled = true; dk.textContent = 'Saving…';
          ctx.api.study.addCards({ name: d.title || 'Flashcards' }, cards.map(c => ({ front: c.front, back: c.back }))).then(r => {
            if (r.ok) { st = { ...st, saved: r.deck.name }; save(st); draw(); } else { dk.disabled = false; dk.textContent = r.error || 'Failed'; }
          });
          return;
        }
        const c = e.target.closest('.fc'); if (c) c.classList.toggle('flip');
      });
      draw(); return el;
    },
    // NexusForge
    steps(d, st, save) {
      const steps = arr(d.steps).filter(s => s && (s.title || typeof s === 'string')).map(s => typeof s === 'string' ? { title: s } : s).slice(0, 20);
      if (!steps.length) return null;
      const done = new Set(arr(st));
      const el = document.createElement('div');
      const draw = () => {
        const pct = Math.round(done.size / steps.length * 100);
        el.innerHTML = `<div class="w-head">⚙ ${esc(d.title || 'Workflow')}<span class="w-score">${done.size}/${steps.length}</span></div><div class="w-bar"><i style="width:${pct}%"></i></div>` +
          steps.map((s, i) => `<label class="st-row ${done.has(i) ? 'done' : ''}"><input type="checkbox" data-i="${i}" ${done.has(i) ? 'checked' : ''}><span><b>${inl(s.title)}</b>${s.detail ? `<small>${inl(s.detail)}</small>` : ''}${s.tool ? `<em>${esc(s.tool)}</em>` : ''}</span></label>`).join('') +
          `<div class="w-actions"><button data-copy>Copy as checklist</button>${pct === 100 ? '<span class="w-done">✓ All done</span>' : ''}</div>`;
      };
      el.addEventListener('change', e => { const i = +e.target.dataset.i; e.target.checked ? done.add(i) : done.delete(i); save([...done]); draw(); });
      el.addEventListener('click', e => { if (e.target.closest('[data-copy]')) { nxCopy(`${d.title || 'Workflow'}\n` + steps.map((s, i) => `${done.has(i) ? '[x]' : '[ ]'} ${s.title}${s.detail ? ' — ' + s.detail : ''}`).join('\n')).catch(() => {}); e.target.textContent = 'Copied'; } });
      draw(); return el;
    },
    // Synergy
    ideas(d, st, save, ctx) {
      const ideas = arr(d.ideas).filter(i => i && i.title).slice(0, 8);
      if (!ideas.length) return null;
      const stars = new Set(arr(st));
      const el = document.createElement('div');
      const draw = () => {
        el.innerHTML = `<div class="w-head">💡 ${esc(d.title || 'Idea board')}<span class="w-score">${stars.size ? stars.size + ' starred' : 'star your favorites'}</span></div><div class="id-grid">` +
          ideas.map((it, i) => `<div class="id-card ${stars.has(i) ? 'star' : ''}"><div class="id-top"><b>${inl(it.title)}</b><button data-star="${i}" title="Star">${stars.has(i) ? '★' : '☆'}</button></div><p>${inl(it.pitch || '')}</p>
            ${arr(it.pros).length ? `<div class="id-pc"><span class="pro">+</span>${arr(it.pros).slice(0, 3).map(inl).join(' · ')}</div>` : ''}${arr(it.cons).length ? `<div class="id-pc"><span class="con">−</span>${arr(it.cons).slice(0, 3).map(inl).join(' · ')}</div>` : ''}
            ${ctx.onAsk ? `<button class="id-x" data-ex="${i}">Expand ▸</button>` : ''}</div>`).join('') + '</div>' +
          (stars.size >= 2 && ctx.onAsk ? `<div class="w-actions"><button data-combine>Combine my starred ideas</button></div>` : '');
      };
      el.addEventListener('click', e => {
        const s = e.target.closest('[data-star]');
        if (s) { const i = +s.dataset.star; stars.has(i) ? stars.delete(i) : stars.add(i); save([...stars]); return draw(); }
        const x = e.target.closest('[data-ex]'); if (x) return ctx.onAsk(`Expand on the idea "${ideas[+x.dataset.ex].title}": how it would work, first steps, and what could go wrong.`);
        if (e.target.closest('[data-combine]')) ctx.onAsk(`Combine these ideas into one plan: ${[...stars].map(i => `"${ideas[i].title}"`).join(', ')}.`);
      });
      draw(); return el;
    },
    // FortressLens
    chart(d) { const h = chart(d); if (!h) return null; const el = document.createElement('div'); el.innerHTML = h; return el; },
    risks(d) {
      const risks = arr(d.risks).filter(r => r && r.risk).slice(0, 9);
      if (!risks.length) return null;
      const c = v => Math.max(1, Math.min(3, Math.round(+v) || 2));
      const cells = [];
      for (let imp = 3; imp >= 1; imp--) for (let lik = 1; lik <= 3; lik++) {
        const here = risks.map((r, i) => ({ r, i })).filter(x => c(x.r.impact) === imp && c(x.r.likelihood) === lik);
        cells.push(`<div class="rk-cell lv${imp + lik}">${here.map(x => `<span title="${esc(x.r.risk)}">${x.i + 1}</span>`).join('')}</div>`);
      }
      const el = document.createElement('div');
      el.innerHTML = `<div class="w-head">🛡 Risk matrix</div><div class="rk-wrap"><div class="rk-y">IMPACT ↑</div><div class="rk-grid">${cells.join('')}</div></div><div class="rk-x">LIKELIHOOD →</div>` +
        `<ol class="rk-list">${risks.map(r => `<li><b>${inl(r.risk)}</b> <small>impact ${c(r.impact)} · likelihood ${c(r.likelihood)}</small>${r.mitigation ? `<div>↳ ${inl(r.mitigation)}</div>` : ''}</li>`).join('')}</ol>`;
      return el;
    },
    // LogicLattice
    logic(d) {
      const prem = arr(d.premises).map(String).slice(0, 10);
      if (!prem.length && !d.conclusion) return null;
      const steps = arr(d.steps).filter(s => s && s.claim).slice(0, 10);
      const ref = f => { const s = String(f); return /^s/i.test(s) ? 'S' + s.replace(/\D/g, '') : 'P' + s.replace(/\D/g, ''); };
      const weak = arr(d.weak).map(String);
      const el = document.createElement('div');
      el.innerHTML = `<div class="w-head">⛓ Logic lattice</div><div class="lg">` +
        prem.map((p, i) => `<div class="lg-node prem"><span class="lg-id">P${i + 1}</span>${inl(p)}</div>`).join('') +
        steps.map((s, i) => `<div class="lg-node step"><span class="lg-id">S${i + 1}</span>${inl(s.claim)}${arr(s.from).length ? `<small>from ${arr(s.from).map(ref).join(', ')}</small>` : ''}</div>`).join('') +
        (d.conclusion ? `<div class="lg-node concl"><span class="lg-id">∴</span>${inl(d.conclusion)}</div>` : '') + '</div>' +
        (arr(d.assumptions).length ? `<div class="lg-sub"><b>Assumptions</b>${arr(d.assumptions).map(a => `<span>${inl(a)}</span>`).join('')}</div>` : '') +
        (weak.length ? `<div class="lg-sub weak"><b>⚠ Weak links</b>${weak.map(a => `<span>${inl(a)}</span>`).join('')}</div>` : '');
      return el;
    },
    // InsightPulse
    // v2.4 Apex (Axiom): Gauntlet stress test
    gauntlet(d, st, save, ctx) {
      const crit = arr(d.critical).filter(x => x && x.issue).slice(0, 8), minor = arr(d.minor).filter(x => x && x.issue).slice(0, 10);
      const score = Math.max(0, Math.min(100, Math.round(+d.score || 0)));
      const verdict = ['pass', 'fix', 'fail'].includes(d.verdict) ? d.verdict : crit.length ? (score < 50 ? 'fail' : 'fix') : score >= 80 ? 'pass' : 'fix';
      if (!crit.length && !minor.length && !d.score) return null;
      const el = document.createElement('div');
      el.classList.add('w-gauntlet', 'gv-' + verdict);
      const canTrack = !!ctx?.api?.axiom;
      const item = (x, cls, i) => `<details class="gi ${cls}"><summary><i></i>${inl(x.issue)}</summary>${x.why ? `<p>${inl(x.why)}</p>` : ''}${x.fix ? `<p class="fix"><b>Fix:</b> ${inl(x.fix)}</p>` : ''}${canTrack && cls === 'crit' ? `<button class="w-btn sm" data-track="${i}">${st?.tracked?.includes(i) ? '✓ On the Threat Board' : '▲ Track on Threat Board'}</button>` : ''}</details>`;
      el.innerHTML = `<div class="w-head">⚔ Gauntlet${d.target ? ` · ${esc(String(d.target).slice(0, 60))}` : ''}</div>
        <div class="g-top"><div class="g-score" style="--p:${score}"><b>${score}</b><small>/100</small></div><div class="g-sum"><b>${crit.length} critical · ${minor.length} minor</b><span>${verdict === 'pass' ? 'Survived the Gauntlet.' : verdict === 'fail' ? 'Does not survive as is.' : crit.length ? 'Fix the critical issues first.' : 'Close. Tighten the minor issues.'}</span></div>
        ${verdict === 'pass' ? '<div class="ax-stamp sm">Acceptable.<br>Proceed.</div>' : ''}</div>
        ${crit.length ? `<div class="g-sec">CRITICAL</div>${crit.map((x, i) => item(x, 'crit', i)).join('')}` : ''}
        ${minor.length ? `<div class="g-sec">MINOR</div>${minor.map((x, i) => item(x, 'min', i)).join('')}` : ''}
        ${arr(d.tests).length ? `<details class="g-tests"><summary>${arr(d.tests).length} test${arr(d.tests).length === 1 ? '' : 's'} it ran</summary><ul>${arr(d.tests).slice(0, 12).map(t => `<li>${inl(t)}</li>`).join('')}</ul></details>` : ''}
        ${arr(d.strengths).length ? `<div class="g-str">✓ ${arr(d.strengths).slice(0, 4).map(inl).join(' · ')}</div>` : ''}`;
      el.addEventListener('click', async e => {
        const b = e.target.closest('[data-track]'); if (!b || !canTrack) return;
        const x = crit[+b.dataset.track]; const r = await ctx.api.axiom.track({ title: x.issue, level: 'red', note: x.why || '', fix: x.fix || '', source: 'gauntlet' });
        if (r?.ok) { b.textContent = '✓ On the Threat Board'; save({ ...(st || {}), tracked: [...(st?.tracked || []), +b.dataset.track] }); }
      });
      return el;
    },
    // v2.7 Memory you control: an agent offers to remember something; nothing is saved unless you tap Remember
    memory(d, st, save, ctx) {
      const list = arr(d.remember).map(x => String(x || '').trim()).filter(x => x.length > 2).slice(0, 6); if (!list.length) return null;
      const can = !!ctx?.api?.memory, done = st?.saved || [];
      const el = document.createElement('div'); el.classList.add('w-dossier', 'w-memory');
      el.innerHTML = `<div class="w-head">🧠 Remember this?</div>${list.map((x, i) => `<div class="ds-row"><span>${inl(x)}</span>${can ? `<button class="w-btn sm" data-m="${i}" ${done.includes(i) ? 'disabled' : ''}>${done.includes(i) ? '✓ Remembered' : 'Remember'}</button>` : ''}</div>`).join('')}<div class="w-note">Every Nexus agent will know this. See or delete it in Settings → Personal.</div>`;
      el.addEventListener('click', async e => {
        const b = e.target.closest('[data-m]'); if (!b || !can) return;
        const r = await ctx.api.memory.add(list[+b.dataset.m], ctx.convId ? { convId: ctx.convId } : null);   // 3.12: in a Space, it's that Space's memory
        b.textContent = r?.ok ? '✓ Remembered' : (r?.error || 'Failed'); if (r?.ok) { b.disabled = true; save({ saved: [...done, +b.dataset.m] }); }
      });
      return el;
    },
    // v2.5 Axiom: risks to track, things to remember
    threats(d, st, save, ctx) {
      const list = arr(d.threats).filter(t => t && t.title).slice(0, 12); if (!list.length) return null;
      const can = !!ctx?.api?.axiom, done = st?.tracked || [];
      const el = document.createElement('div'); el.classList.add('w-threats');
      el.innerHTML = `<div class="w-head">▲ Threats</div>${list.map((t, i) => `<div class="th-row lv-${['red', 'amber', 'green'].includes(t.level) ? t.level : 'amber'}"><i></i><div><b>${inl(t.title)}</b>${t.note ? `<small>${inl(t.note)}</small>` : ''}${t.fix ? `<small class="fix">→ ${inl(t.fix)}</small>` : ''}</div>${can ? `<button class="w-btn sm" data-t="${i}" ${done.includes(i) ? 'disabled' : ''}>${done.includes(i) ? '✓ Tracking' : 'Track'}</button>` : ''}</div>`).join('')}`;
      el.addEventListener('click', async e => {
        const b = e.target.closest('[data-t]'); if (!b || !can) return;
        const t = list[+b.dataset.t]; const r = await ctx.api.axiom.track({ title: t.title, level: t.level, note: t.note || '', fix: t.fix || '', source: 'axiom' });
        if (r?.ok) { b.textContent = '✓ Tracking'; b.disabled = true; save({ tracked: [...done, +b.dataset.t] }); }
      });
      return el;
    },
    dossier(d, st, save, ctx) {
      const list = arr(d.add).filter(x => x && x.text).slice(0, 10); if (!list.length) return null;
      const can = !!ctx?.api?.axiom, done = st?.saved || [];
      const el = document.createElement('div'); el.classList.add('w-dossier');
      el.innerHTML = `<div class="w-head">🗂 Save to your Dossier?</div>${list.map((x, i) => `<div class="ds-row"><span class="ds-kind">${esc(x.kind || 'fact')}</span><span>${inl(x.text)}${x.due ? ` <small>· due ${esc(x.due)}</small>` : ''}</span>${can ? `<button class="w-btn sm" data-s="${i}" ${done.includes(i) ? 'disabled' : ''}>${done.includes(i) ? '✓ Saved' : 'Save'}</button>` : ''}</div>`).join('')}<div class="w-note">Axiom only remembers what you save. Edit it any time in Settings → Axiom.</div>`;
      el.addEventListener('click', async e => {
        const b = e.target.closest('[data-s]'); if (!b || !can) return;
        const r = await ctx.api.axiom.addEntry(list[+b.dataset.s]);
        b.textContent = r?.ok ? '✓ Saved' : (r?.error || 'Failed'); if (r?.ok) { b.disabled = true; save({ saved: [...done, +b.dataset.s] }); }
      });
      return el;
    },
    // v2.4 Apex (Axiom): Verdict decision matrix
    verdict(d) {
      const crit = arr(d.criteria).filter(c => c && c.name).slice(0, 6), opts = arr(d.options).filter(o => o && o.name).slice(0, 5);
      if (!opts.length) return null;
      const w = crit.map(c => Math.max(1, Math.min(5, +c.weight || 1))), wsum = w.reduce((a, b) => a + b, 0) || 1;
      const total = o => crit.length ? arr(o.scores).slice(0, crit.length).reduce((a, v, i) => a + (Math.max(0, Math.min(10, +v || 0)) * w[i]), 0) / wsum : 0;
      const ranked = opts.map(o => ({ ...o, t: total(o) })).sort((a, b) => b.t - a.t);
      const win = String(d.winner || ranked[0].name), conf = Math.max(0, Math.min(100, Math.round(+d.confidence || 0)));
      const el = document.createElement('div'); el.classList.add('w-verdict');
      el.innerHTML = `<div class="w-head">⚖ Verdict${d.question ? ` · ${esc(String(d.question).slice(0, 70))}` : ''}</div>
        <div class="v-win"><small>RECOMMENDATION</small><b>${esc(win)}</b>${conf ? `<span>${conf}% confident</span>` : ''}${d.runnerUp ? `<em>Runner-up: ${esc(d.runnerUp)}</em>` : ''}</div>
        ${crit.length ? `<table class="v-tab"><tr><th></th>${crit.map((c, i) => `<th title="weight ${w[i]}">${esc(String(c.name).slice(0, 18))}<small>×${w[i]}</small></th>`).join('')}<th>Score</th></tr>
          ${ranked.map(o => `<tr class="${o.name === win ? 'win' : ''}"><td><b>${esc(o.name)}</b>${o.note ? `<small>${inl(o.note)}</small>` : ''}</td>${crit.map((_, i) => `<td>${Math.round(+arr(o.scores)[i] || 0)}</td>`).join('')}<td class="v-t">${o.t.toFixed(1)}</td></tr>`).join('')}</table>` : ''}
        ${d.wouldChange ? `<div class="v-flip">↺ Would change if: ${inl(d.wouldChange)}</div>` : ''}`;
      return el;
    },
    insights(d) {
      const ins = arr(d.insights).filter(i => i && i.title).slice(0, 8);
      if (!ins.length && !d.headline) return null;
      const el = document.createElement('div');
      el.innerHTML = `<div class="w-head">⚡ Insights</div>${d.headline ? `<div class="in-head">${inl(d.headline)}</div>` : ''}<div class="in-grid">` +
        ins.sort((a, b) => (+b.strength || 0) - (+a.strength || 0)).map(i => `<div class="in-card"><div class="in-pulse">${[1, 2, 3].map(n => `<i class="${n <= (+i.strength || 2) ? 'on' : ''}"></i>`).join('')}</div><b>${inl(i.title)}</b><p>${inl(i.detail || '')}</p></div>`).join('') + '</div>';
      return el;
    },
    // Envision
    palette(d) {
      const colors = arr(d.colors).filter(c => c && /^#[0-9a-f]{3,8}$/i.test(c.hex)).slice(0, 8);
      if (!colors.length) return null;
      const el = document.createElement('div');
      el.innerHTML = `<div class="w-head">🎨 Palette</div><div class="pl-row">${colors.map(c => `<button class="pl-sw" data-hex="${esc(c.hex)}" title="Copy ${esc(c.hex)}"><i style="background:${esc(c.hex)}"></i><b>${esc(c.name || '')}</b><small>${esc(c.hex)}</small></button>`).join('')}</div>`;
      el.addEventListener('click', e => { const b = e.target.closest('[data-hex]'); if (b) { nxCopy(b.dataset.hex).catch(() => {}); b.querySelector('small').textContent = 'copied'; } });
      return el;
    },
    // Homework helper (4.8.5): the plan step by step (do + why), hints for when you're stuck, "explain this step",
    // "show me another example", your own attempt checked, and the answer last
    hints(d, st, save, ctx) {
      const hints = arr(d.hints).map(String).filter(Boolean).slice(0, 6);
      const steps = arr(d.steps).map(x => typeof x === 'string' ? { do: x, why: '' } : { do: String(x?.do || x?.step || ''), why: String(x?.why || '') }).filter(x => x.do).slice(0, 8);
      if (!hints.length && !steps.length && !d.answer) return null;
      const s0 = { shown: 0, steps: 1, answer: false, ...(st || {}) };
      const prob = String(d.problem || 'this problem').slice(0, 300);
      const el = document.createElement('div');
      const draw = () => {
        const nSteps = Math.min(s0.steps, steps.length);
        el.innerHTML = `<div class="w-head">📐 Homework helper<span class="w-score">${s0.answer ? 'solution shown' : steps.length ? `step ${nSteps} of ${steps.length}` : `${s0.shown}/${hints.length} hints`}</span></div>
          ${d.concept ? `<div class="hw-concept">The idea: <b>${inl(d.concept)}</b></div>` : ''}
          ${steps.length ? `<ol class="hw-steps">${steps.slice(0, nSteps).map((x, i) => `<li><div>${inl(x.do)}</div>${x.why ? `<small>Why: ${inl(x.why)}</small>` : ''}${ctx.onAsk ? `<button class="link" data-h="explain" data-i="${i}">Explain this step more</button>` : ''}</li>`).join('')}</ol>` : ''}
          <div class="hw-hints">${hints.slice(0, s0.shown).map((h, i) => `<div class="hw-hint"><span>Hint ${i + 1}</span>${inl(h)}</div>`).join('')}</div>
          ${s0.answer ? `<div class="hw-answer"><span>Solution</span>${inl(d.answer || '')}</div>${d.check ? `<div class="hw-check">✓ Check it: ${inl(d.check)}</div>` : ''}` : ''}
          <div class="w-actions">${nSteps < steps.length && !s0.answer ? `<button data-h="step">Next step</button>` : ''}
            ${s0.shown < hints.length && !s0.answer ? `<button data-h="next" class="ghost">${s0.shown ? "Still stuck: another hint" : "I'm stuck: give me a hint"}</button>` : ''}
            ${ctx.onAsk && !s0.answer ? '<button data-h="example" class="ghost">Show me another example</button>' : ''}
            ${!s0.answer ? `<button data-h="answer" class="ghost">${s0.shown < hints.length || nSteps < steps.length ? 'Skip to the answer' : 'Show the answer'}</button>` : ''}</div>
          ${ctx.onAsk ? `<div class="hw-try"><input placeholder="Try the next step (or the answer) and I'll check it…"><button data-h="check">Check my work</button></div>` : ''}`;
      };
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-h]'); if (!b) return;
        const h = b.dataset.h;
        if (h === 'step') s0.steps++;
        if (h === 'next') s0.shown++;
        if (h === 'answer') { if (!b.dataset.sure && (s0.shown < hints.length || s0.steps < steps.length)) { b.dataset.sure = 1; b.textContent = 'Sure? Try one more step first'; return; } s0.answer = true; s0.steps = steps.length; }
        if (h === 'explain') { const x = steps[+b.dataset.i]; return ctx.onAsk(`@Homework Explain this step in "${prob}" more simply, with a tiny example: ${x.do}${x.why ? ` (why: ${x.why})` : ''}. Don't give the final answer.`); }
        if (h === 'example') return ctx.onAsk(`@Homework Show me another example like "${prob}" with different numbers, solved step by step, then let me try mine again. Don't solve mine.`);
        if (h === 'check') { const v = el.querySelector('.hw-try input').value.trim(); if (v) ctx.onAsk(`@Homework Here's my work on "${prob}": ${v}. Tell me what I got right, where exactly I went wrong (if I did) and why, and what to do next. Don't just give me the answer.`); return; }
        save({ ...s0 }); draw();
      });
      el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.hw-try input')) el.querySelector('[data-h="check"]').click(); });
      draw(); return el;
    },
    // Proactix / Proactix 2.0
    next(d, st, save, ctx) {
      const next = arr(d.next).map(String).filter(Boolean).slice(0, 5);
      if (!next.length && !d.remind) return null;
      const el = document.createElement('div');
      el.className = 'nx-wrap';
      el.innerHTML = `<div class="nx-head">NEXT</div><div class="nx-chips">${next.map((t, i) => `<button data-n="${i}" ${ctx.onAsk ? '' : 'disabled'}>${esc(t)}</button>`).join('')}` +
        (d.remind ? `<button class="nx-remind" data-remind ${st === 'added' ? 'disabled' : ''}>${st === 'added' ? '✓ Reminder added' : '⏰ Remind me: ' + esc(String(d.remind).slice(0, 70))}</button>` : '') + '</div>';
      el.addEventListener('click', async e => {
        const b = e.target.closest('[data-n]'); if (b && ctx.onAsk) return ctx.onAsk(next[+b.dataset.n]);
        const r = e.target.closest('[data-remind]');
        if (r && ctx.api?.addReminder) {
          r.disabled = true; r.textContent = 'Adding…';
          const res = await ctx.api.addReminder(String(d.remind));
          r.textContent = res.ok ? '✓ Reminder added' : res.error; if (res.ok) save('added'); else r.disabled = false;
        }
      });
      return el;
    },
    // 3.13: a timeline (history, schedules, anything in order)
    timeline(d) {
      const ev = arr(d.events).filter(e => e && (e.title || e.when)).slice(0, 20); if (!ev.length) return null;
      const el = document.createElement('div');
      el.innerHTML = `<div class="w-head">◷ ${esc(d.title || 'Timeline')}<span class="w-score">${ev.length} events</span></div><div class="tl">${ev.map(e => `<div class="tl-e"><span class="tl-dot"></span><div><span class="tl-when">${esc(String(e.when || ''))}</span><b>${inl(e.title || '')}</b>${e.detail ? `<small>${inl(e.detail)}</small>` : ''}</div></div>`).join('')}</div>
        <div class="w-actions"><button data-copy>Copy</button></div>`;
      el.addEventListener('click', e => { if (e.target.closest('[data-copy]')) { nxCopy(`${d.title || 'Timeline'}\n` + ev.map(x => `${x.when || ''} — ${x.title || ''}${x.detail ? ': ' + x.detail : ''}`).join('\n')).catch(() => {}); e.target.textContent = 'Copied'; } });
      return el;
    },
    // 3.13: options side by side, the better value marked, and a pick
    compare(d) {
      const opts = arr(d.options).map(String).slice(0, 4), rows = arr(d.rows).filter(r => r && r.label && Array.isArray(r.values)).slice(0, 16);
      if (opts.length < 2 || !rows.length) return null;
      const pick = d.pick && Number.isInteger(+d.pick.option) && +d.pick.option < opts.length ? d.pick : null;
      const el = document.createElement('div');
      el.innerHTML = `<div class="w-head">▥ ${esc(d.title || 'Compare')}</div><div class="cmpw-wrap"><table class="cmpw"><tr><th></th>${opts.map((o, i) => `<th class="${pick && +pick.option === i ? 'pick' : ''}">${inl(o)}${pick && +pick.option === i ? '<i>PICK</i>' : ''}</th>`).join('')}</tr>
        ${rows.map(r => `<tr><td>${inl(r.label)}</td>${opts.map((_, i) => `<td class="${+r.best === i ? 'best' : ''}">${inl(String(r.values[i] ?? '—'))}</td>`).join('')}</tr>`).join('')}</table></div>
        ${pick ? `<div class="w-note">Pick: <b>${inl(opts[+pick.option])}</b>${pick.why ? ' · ' + inl(pick.why) : ''}</div>` : ''}`;
      return el;
    },
    // 3.13: a timer you can start right in the answer (with steps, like 25 min focus then 5 min break)
    timer(d, st, save) {
      const steps = (arr(d.steps).filter(s => s && +s.minutes > 0).slice(0, 12).map(s => ({ label: String(s.label || 'Timer'), min: Math.min(600, +s.minutes) })));
      if (!steps.length && +d.minutes > 0) steps.push({ label: String(d.label || 'Timer'), min: Math.min(600, +d.minutes) });
      if (!steps.length) return null;
      const el = document.createElement('div'); let t = null, idx = 0, left = steps[0].min * 60, running = false;
      const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      const draw = () => { el.innerHTML = `<div class="w-head">⏱ ${esc(d.label || steps[idx].label)}<span class="w-score">${steps.length > 1 ? `step ${idx + 1}/${steps.length}` : ''}</span></div>
        <div class="tmr"><b class="tmr-t">${fmt(left)}</b><span>${esc(steps[idx].label)}</span></div><div class="w-bar"><i style="width:${Math.round((1 - left / (steps[idx].min * 60)) * 100)}%"></i></div>
        ${steps.length > 1 ? `<div class="tmr-steps">${steps.map((s, i) => `<span class="${i === idx ? 'on' : i < idx ? 'done' : ''}">${esc(s.label)} ${s.min}m</span>`).join('')}</div>` : ''}
        <div class="w-actions"><button data-go>${running ? 'Pause' : left < steps[idx].min * 60 ? 'Resume' : 'Start'}</button><button data-reset>Reset</button>${steps.length > 1 ? '<button data-skip>Next step</button>' : ''}</div>`; };
      const tick = () => { left--; if (left <= 0) { try { new Notification(`${steps[idx].label} done`, { body: idx + 1 < steps.length ? `Next: ${steps[idx + 1].label}` : 'All done.' }); } catch {} if (idx + 1 < steps.length) { idx++; left = steps[idx].min * 60; } else { clearInterval(t); running = false; left = 0; save?.({ done: Date.now() }); } } draw(); };
      el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.go !== undefined) { running = !running; clearInterval(t); if (running) t = setInterval(tick, 1000); }
        if (b.dataset.reset !== undefined) { clearInterval(t); running = false; idx = 0; left = steps[0].min * 60; }
        if (b.dataset.skip !== undefined && idx + 1 < steps.length) { idx++; left = steps[idx].min * 60; }
        draw(); });
      draw(); return el;
    }
  };
  const LANG = { 'nexus-timeline': 'timeline', 'nexus-compare': 'compare', 'nexus-timer': 'timer', 'nexus-quiz': 'quiz', 'nexus-flashcards': 'flashcards', 'nexus-steps': 'steps', 'nexus-ideas': 'ideas', 'nexus-chart': 'chart', 'nexus-risks': 'risks', 'nexus-logic': 'logic', 'nexus-insights': 'insights', 'nexus-palette': 'palette', 'nexus-next': 'next', 'nexus-hints': 'hints', 'nexus-gauntlet': 'gauntlet', 'nexus-verdict': 'verdict', 'nexus-threats': 'threats', 'nexus-dossier': 'dossier', 'nexus-memory': 'memory' };

  // SVG concept sketch → an <img> (scripts never run inside images).
  function svgImage(src) {
    const s = String(src || '').trim();
    if (!/^<svg[\s>]/i.test(s) || s.length > 60000) return null;
    const clean = s.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '').replace(/(href|xlink:href)\s*=\s*("https?:[^"]*"|'https?:[^']*')/gi, '');
    const el = document.createElement('div');
    el.className = 'w-svg';
    const img = document.createElement('img');
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(clean.includes('xmlns') ? clean : clean.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"'));
    img.alt = 'Concept sketch';
    img.onerror = () => { el.innerHTML = '<div class="w-note">This sketch could not be drawn.</div>'; };
    el.appendChild(img);
    return el;
  }

  function codeTools(pre, lang, ctx) {
    const code = pre.querySelector('code')?.textContent || '';
    const bar = document.createElement('div');
    bar.className = 'code-bar';
    const js = /^(js|javascript|mjs)$/.test(lang);
    bar.innerHTML = `<span>${esc(lang || 'code')}</span><button data-a="copy">Copy</button>${ctx.api?.code ? '<button data-a="save">Save…</button>' : ''}${js && ctx.api?.code ? '<button data-a="run">▶ Run</button>' : ''}`;
    let out = null;
    bar.addEventListener('click', async e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'copy') { nxCopy(code).catch(() => {}); e.target.textContent = 'Copied'; setTimeout(() => { e.target.textContent = 'Copy'; }, 1200); }
      if (a === 'save') { const r = await ctx.api.code.save(code, lang); if (r.ok) e.target.textContent = 'Saved'; }
      if (a === 'run') {
        if (!out) { out = document.createElement('pre'); out.className = 'code-out'; pre.after(out); }
        out.textContent = 'Running…'; out.classList.remove('err');
        const r = await ctx.api.code.run(code);
        out.textContent = (r.out ? r.out + '\n' : '') + (r.ok ? (r.out ? '' : '(no output)') : '✖ ' + r.error);
        out.classList.toggle('err', !r.ok);
      }
    });
    pre.classList.add('has-bar');
    pre.before(bar);
  }

  function shapeKind(src) {
    const j = parseJSON(src); if (!j || typeof j !== 'object' || Array.isArray(j)) return undefined;
    if ((Array.isArray(j.critical) || Array.isArray(j.minor)) && ('score' in j || 'verdict' in j)) return 'gauntlet';
    if (Array.isArray(j.options) && (Array.isArray(j.criteria) || 'winner' in j)) return 'verdict';
    if (Array.isArray(j.threats) && j.threats[0]?.title) return 'threats';
    if (Array.isArray(j.add) && j.add[0]?.text) return 'dossier';
    if (Array.isArray(j.remember) && typeof j.remember[0] === 'string') return 'memory';
    if (Array.isArray(j.questions) && j.questions[0]?.choices) return 'quiz';
    if (Array.isArray(j.cards) && j.cards[0]?.front) return 'flashcards';
    if (Array.isArray(j.premises) && 'conclusion' in j) return 'logic';
    if ((Array.isArray(j.hints) || Array.isArray(j.steps)) && 'problem' in j) return 'hints';
    return undefined;
  }
  function enhance(body, m, ctx = {}) {
    if (!body) return;
    const counts = {};
    body.querySelectorAll('pre').forEach(pre => {
      const lang = pre.dataset.lang || '';
      // A widget written as ```json (or untagged) still becomes the widget when its JSON has the right shape
      const kind = LANG[lang] || (!ctx.live && /^(json|js|javascript)?$/i.test(lang) ? shapeKind(pre.textContent) : undefined);
      if (ctx.live) { if (kind) pre.classList.add('w-pending'); return; }
      if (kind) {
        const d = parseJSON(pre.textContent);
        const idx = counts[kind] = (counts[kind] || 0) + 1;
        const key = kind + (idx > 1 ? idx : '');
        const st = m?.widget?.[key];
        const save = v => { if (m && ctx.convId && m.ts && ctx.api?.conv?.patchWidget) { m.widget = { ...(m.widget || {}), [key]: v }; ctx.api.conv.patchWidget(ctx.convId, m.ts, key, v); } };
        let el = null;
        try { el = d && BUILD[kind](d, st, save, ctx); } catch (e) { console.error('widget ' + kind, e); }   // one bad widget never breaks the rest of the answer
        if (el) { el.classList.add('widget', 'w-' + kind); pre.replaceWith(el); }
        else pre.insertAdjacentHTML('beforebegin', '<div class="w-note">This widget\'s data was malformed, so here it is as text.</div>');
        return;
      }
      if (lang === 'svg') { const el = svgImage(pre.textContent); if (el) { pre.replaceWith(el); return; } }
      codeTools(pre, lang, ctx);
    });
  }

  window.NexusWidgets = { enhance, parseJSON, chart, BUILD, LANG };
})();
