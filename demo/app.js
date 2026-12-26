import { createGame, advance, hedgeNow, snapshot } from '../src/game.js'
import { surfaceGrid, checkSurface } from '../src/surface.js'
import { drawSurface, drawPath } from './draw.js'

const el = id => document.getElementById(id)
const money = x => (x < 0 ? '−' : '') + '$' + Math.abs(x).toFixed(2)
const act = el('act'), replay = el('replay'), tape = el('tape')
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
let state, start, active = false, lastTick = -1, seed = 41
const example = snapshot(advance(createGame(932),60000))
const renderTape = () => drawPath(tape, state ? snapshot(state) : example, !state)
new ResizeObserver(renderTape).observe(tape)

function render(view) {
  el('stock').textContent = money(view.spot)
  el('target').textContent = view.delta.toFixed(2)
  el('shares').textContent = view.shares.toFixed(2)
  el('fees').textContent = money(view.costs)
  el('clock').textContent = Math.ceil(view.remainingMs/1000)+'s'
  act.disabled = !view.canHedge
  drawPath(tape,view,false)
  lastTick = view.tick
}

function update(tap = false) {
  if (!active) return
  state = advance(state,performance.now()-start)
  if (tap) state = hedgeNow(state)
  const view = snapshot(state)
  if (tap || view.tick !== lastTick) render(view)
  if (view.done) {
    active = false
    el('status').textContent = 'Comparing your trades with 2,000 paths…'
    worker.postMessage(state)
  }
}
function frame() {
  update()
  if (active) requestAnimationFrame(frame)
}
function begin() {
  state = createGame(seed)
  start = performance.now()
  active = true
  lastTick = -1
  el('results').hidden = replay.hidden = true
  act.textContent = 'Hedge'
  el('status').textContent = 'Hedge when you choose. You can trade once per price move.'
  el('legend').textContent = 'Red dots mark your trades and the latest price'
  frame()
}
act.onclick = () => {
  if (active) update(true)
  else { seed++; begin() }
}
replay.onclick = begin
worker.onmessage = ({ data }) => {
  const rows = [['you','You'],['never','Never'],['daily','Daily'],['band','Band']]
  el('scores').replaceChildren(...rows.map(([key,title]) => {
    const r = data[key], tr = document.createElement('tr')
    tr.insertCell().textContent = title
    for (const key of ['pnl','costs','error']) {
      const cell = tr.insertCell()
      cell.textContent = money(r[key])
      const rank = document.createElement('small')
      rank.textContent = r.percentile[key === 'error' ? 'absError' : key].toFixed(1)+'%'
      cell.append(rank)
    }
    return tr
  }))
  el('status').textContent = 'Round over. Your net result was '+money(data.you.pnl)+'.'
  el('results').hidden = replay.hidden = act.disabled = false
  act.textContent = 'New round'
}

const form = el('controls'), mesh = el('mesh')
let grid, angle, tilt, drag
let points
const draw = () => {
  points = drawSurface(mesh,grid,angle,tilt)
  inspect(grid[0][Math.floor(grid[0].length/2)])
}
function inspect(p) {
  el('probe').textContent = (p.time*12).toFixed(1)+' months · Strike at '+
    (100*Math.exp(p.k)).toFixed(1)+'% of forward · '+(100*p.vol).toFixed(1)+'% volatility'
}
function probe(e) {
  const distance = p => (p.x-e.offsetX)**2 + (p.y-e.offsetY)**2
  const nearest = points.reduce((a,b) => distance(a) < distance(b) ? a : b)
  if (distance(nearest) < 625) inspect(nearest.point)
}
function change() {
  const p = {}
  for (const input of form.querySelectorAll('input')) {
    p[input.id] = input.valueAsNumber
    input.previousElementSibling.value = input.id === 'level'
      ? Math.round(p.level*100)+'%' : p[input.id].toFixed(2)
  }
  grid = surfaceGrid(p)
  const { butterfly, calendar, minG } = checkSurface(p)
  const errors = []
  if (calendar === 'fail') errors.push('Calendar arbitrage. Total variance falls with maturity.')
  if (butterfly === 'unresolved') errors.push('Butterfly check inconclusive. A sufficient bound failed.')
  if (butterfly === 'fail') errors.push(minG < 0 ? 'Butterfly arbitrage. Negative density.' : 'Butterfly arbitrage. Wing too steep.')
  el('diagnostics').textContent = errors.join(' ') || 'Calendar and butterfly checks pass through two years.'
  el('diagnostics').classList.toggle('warn',!!errors.length)
  draw()
}
function reset() {
  angle = .63
  tilt = .38
  change()
}
form.oninput = change
form.onreset = e => {
  e.preventDefault()
  for (const input of form.querySelectorAll('input')) input.value = input.defaultValue
  reset()
}
mesh.onpointerdown = e => {
  probe(e)
  mesh.setPointerCapture(e.pointerId)
  drag = { x: e.clientX, y: e.clientY, angle, tilt }
}
const limit = v => Math.min(.58, Math.max(.2, v))
mesh.onpointermove = e => {
  if (!drag || !mesh.hasPointerCapture(e.pointerId)) return probe(e)
  angle = drag.angle + (e.clientX-drag.x)/110
  tilt = limit(drag.tilt + (e.clientY-drag.y)/250)
  draw()
}
mesh.onlostpointercapture = () => { drag = null }
mesh.onkeydown = e => {
  if (!e.key.startsWith('Arrow')) return
  e.preventDefault()
  if (e.key === 'ArrowLeft') angle -= .13
  if (e.key === 'ArrowRight') angle += .13
  if (e.key === 'ArrowUp') tilt = limit(tilt+.05)
  if (e.key === 'ArrowDown') tilt = limit(tilt-.05)
  draw()
}
reset()
new ResizeObserver(draw).observe(mesh)
