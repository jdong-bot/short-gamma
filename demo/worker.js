import { prepareBenchmarks, scoreGame } from '../src/game.js'

const bank = prepareBenchmarks()
self.onmessage = ({ data }) => self.postMessage(scoreGame(data,bank))
