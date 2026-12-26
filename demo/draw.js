const red = '#d8232a'
const ink = '#181818'

function frame(canvas) {
  const { width: w, height: h } = canvas.getBoundingClientRect()
  const ratio = Math.min(3, window.devicePixelRatio)
  canvas.width = Math.round(w*ratio)
  canvas.height = Math.round(h*ratio)
  const ctx = canvas.getContext('2d')
  ctx.scale(ratio,ratio)
  ctx.font = '12px system-ui, sans-serif'
  ctx.fillStyle = '#555'
  function line(points, color, width = 1, fill = false) {
    ctx.beginPath()
    for (const p of points) ctx.lineTo(p.x,p.y)
    if (fill) {
      ctx.closePath()
      ctx.fillStyle = 'white'
      ctx.fill()
    }
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  return { ctx, w, h, line }
}

export function drawPath(canvas, { prices, dates }, example) {
  const { ctx, w, h, line } = frame(canvas)
  const range = Math.max(4, Math.ceil(Math.max(...prices.map(s => Math.abs(s-100)))))
  const x = i => 8 + (w-56)*i/120
  const y = s => 11 + (h-49)*(.5 - .5*(s-100)/range)
  ctx.textAlign = 'right'
  for (const s of [100-range,100,100+range]) {
    ctx.setLineDash(s === 100 ? [5,4] : [])
    line([{x:x(0),y:y(s)},{x:x(120),y:y(s)}],s === 100 ? '#999' : '#e1e1e1')
    ctx.fillText('$'+s,w-1,y(s)+4)
  }
  ctx.setLineDash([])
  for (const day of [0,10,20,30]) {
    ctx.textAlign = day ? 'center' : 'left'
    ctx.fillText(day ? String(day) : 'Day 0',x(4*day),h-9)
  }
  line(Array.from(prices,(s,i) => ({ x:x(i), y:y(s) })),ink,2)
  for (const i of [...dates, prices.length-1]) {
    ctx.beginPath()
    ctx.arc(x(i),y(prices[i]), i === prices.length-1 ? 4.5 : 3.25,0,2*Math.PI)
    ctx.fillStyle = example ? ink : red
    ctx.fill()
  }
}

export function drawSurface(canvas, grid, angle, tilt) {
  const { ctx, w, h, line } = frame(canvas)
  const cos = Math.cos(angle), sin = Math.sin(angle)
  const ceiling = Math.ceil(10*Math.max(...grid.flat().map(p => p.vol)))/10
  const radius = Math.min((w-73)/(2*(Math.abs(cos)+Math.abs(sin))), (h-85)/2.3)
  const height = h - 85 - 2*radius*(Math.abs(cos)+Math.abs(sin))*tilt
  const project = (x,y,z) => ({
    x: w/2 + radius*(x*cos-y*sin),
    y: (h+height)/2 - 5 + radius*tilt*(x*sin+y*cos) - z*height,
    depth: x*sin + y*cos
  })
  const fx = Math.sign(sin) || 1, fy = Math.sign(cos) || 1
  const base = (x,y) => project(x,y,0)
  const v = grid.map((row,i) => row.map((p,j) =>
    ({ ...project(2*j/(row.length-1)-1,2*i/(grid.length-1)-1,p.vol/ceiling), point: p })))
  for (const t of [-1,-.5,0,.5,1]) {
    line([base(t,-1),base(t,1)], '#e1e1e1')
    line([base(-1,t),base(1,t)], '#e1e1e1')
  }
  const sideX = cos > 0 ? -1 : 1, sideY = sin > 0 ? 1 : -1
  const top = project(sideX,sideY,1)
  line([base(sideX,sideY), top], '#999')
  ctx.fillText('Volatility '+Math.round(ceiling*100)+'%', top.x-24, top.y-10)
  const cells = []
  for (let i = 1; i < v.length; i++) {
    for (let j = 1; j < v[i].length; j++) {
      const points = [v[i-1][j-1],v[i-1][j],v[i][j],v[i][j-1]]
      cells.push({ points, depth: points[0].depth + points[2].depth, j })
    }
  }
  cells.sort((a,b) => a.depth-b.depth)
  const mid = (v[0].length-1)/2
  for (const { points, j } of cells) {
    line(points, '#353535', .67, true)
    if (j === mid || j === mid+1) {
      line(j === mid ? points.slice(1,3) : [points[0],points[3]], red, 2.2)
    }
  }
  ctx.fillStyle = ink
  ctx.textAlign = 'center'
  const placed = []
  const label = (p,s) => {
    const pad = ctx.measureText(s).width/2 + 3
    const x = Math.min(w-pad, Math.max(pad,p.x))
    if (placed.some(r => Math.abs(r.x-x) < pad+r.pad && Math.abs(r.y-p.y) < 16)) return
    placed.push({ x, y:p.y, pad })
    ctx.fillText(s,x,p.y+23)
  }
  label(base(0,fy),'Log(strike / forward)')
  label(base(fx,0),'Time to expiry')
  for (const t of [-1,1]) {
    const p = base(t,fy)
    const q = base(fx,t)
    if (t !== fx) label(p,t < 0 ? '−0.35' : '0.35')
    if (t !== fy) label(q,t < 0 ? '1 mo' : '2 yr')
  }
  return v.flat()
}
