import { BED, SFX, SR, music } from './synth.js';
const send = (k, n, d) => self.postMessage({ k, n, d, SR }, [d.buffer]), FIRST = ['tick', 'grab', 'lock', 'ping', 'swish', 'chirp', 'ding0', 'boing', 'splash', 'bump', 'fall', 'drip'];
for (const n of FIRST) send('sfx', n, SFX[n]()); send('bed', 'sea', BED.sea()); const g = music(); let r; do r = g.next(); while (!r.done); r.value.forEach((d, i) => send('music', i, d)); for (const n in SFX) if (!FIRST.includes(n)) send('sfx', n, SFX[n]()); self.postMessage({ k: 'done' });
