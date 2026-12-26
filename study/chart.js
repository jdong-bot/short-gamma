/** SVG scatter plot of the same paired policies as RESULTS.json. */
export function chart(rows) {
  const x = r => 72 + (r.cost.value-.15)*1660
  const y = r => 361 - (r.es05.value-.8)*290
  const visible = rows.filter(r => r.es05.value <= 1.8)
  const clocks = visible.filter(r => r.policy.every).sort((a,b) => a.cost.value-b.cost.value)
  const bands = visible.filter(r => r.policy.band)
  const ink = '#181818', red = '#d8232a'
  const line = (rr, color) => `<polyline fill="none" stroke="${color}" stroke-width="2" points="${rr.map(r => x(r).toFixed(2)+','+y(r).toFixed(2)).join(' ')}"/>
    ${rr.map(r => `<circle cx="${x(r).toFixed(2)}" cy="${y(r).toFixed(2)}" r="4" fill="${color}"><title>${r.policy.band ? 'Band '+r.policy.band : 120/r.policy.every+' intervals'} · cost $${r.cost.value.toFixed(3)} · loss $${r.es05.value.toFixed(3)}</title></circle>`).join('\n')}`
  const label = (r, dx, dy, title, color = ink) => `<text font-weight="600" x="${(x(r)+dx).toFixed(1)}" y="${(y(r)+dy).toFixed(1)}" fill="${color}">${title}</text>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 454" role="img" aria-labelledby="title desc">
<title id="title">Trading costs and average loss in the worst 5% of simulations</title>
<desc id="desc">The 0.05 delta band sits below and left of daily hedging. Each dot is a rule evaluated on the same 50,000 simulated paths.</desc>
<rect width="680" height="454" fill="white"/>
<g font-family="system-ui, sans-serif" font-size="14" fill="${ink}">
<text x="28" y="33" font-weight="650" font-size="20">What did the worst 5% of runs cost?</text>
<text x="28" y="60">Average loss after fees, per option</text>
<text x="633" y="60" text-anchor="end" font-weight="600">Fixed clock<tspan fill="${red}" dx="24">Delta band</tspan></text>
${[.8,1,1.2,1.4,1.6].map(v => `<path d="M72 ${361-(v-.8)*290}h560" stroke="#ddd"/><text x="61" y="${366-(v-.8)*290}" text-anchor="end">$${v.toFixed(2)}</text>`).join('\n')}
${[.15,.20,.25,.30,.35,.40,.45].map(v => `<text x="${72+(v-.15)*1660}" y="384" text-anchor="middle">$${v.toFixed(2)}</text>`).join('\n')}
${line(clocks,ink)}
${line(bands,red)}
${label(rows[0],10,-12,'Daily')}
${label(rows[1],-81,-14,'4× a day')}
${label(rows[5],11,3,'Every 3 days')}
${label(rows.find(r=>r.policy.band === .05),-93,2,'0.05 band',red)}
<text x="340" y="411" text-anchor="middle">Average trading fees per option</text>
<text x="28" y="440" font-size="13" fill="#535353">50,000 simulated paths · 10 basis points per trade · Four slower clocks above $1.80 omitted.</text>
</g></svg>\n`
}
