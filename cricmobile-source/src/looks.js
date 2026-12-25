import { csvExtra } from './data.js';
// How players look: skin tone, hair, beard and height. Rough impressions only, not portraits.
export const SKINS = ['#f0bd9a', '#dda478', '#bf8453', '#874f2e', '#a4683d', '#683f27', '#e6ae86', '#4a2c1d'];
const BIAS = { AUS: [0, 0, 6, 6], ENG: [0, 0, 6, 6], NZ: [0, 0, 6, 6], IRE: [0, 0, 0, 6], IND: [2, 4, 2, 4, 1], PAK: [1, 2, 2, 4], SL: [3, 4, 3, 4], BAN: [2, 4, 4, 3], AFG: [6, 1, 1, 2], WI: [5, 7, 3, 5, 7], SA: [0, 5, 7, 6, 5, 0], ZIM: [5, 7, 5, 5, 7] };
// name: skin, hair style, hair colour, beard, height in cm (blank keeps the default)
// hair: 0 shaved, 1 very short, 2 short, 3 fuller, 4 long, 5 turban · beard: 0 none, 1 stubble, 2 short, 3 full, 4 moustache
const L = `Usman Khawaja:2,2,k,2,177|Steve Smith:0,2,l,1,176|Travis Head:0,3,b,4,175|Cameron Green:0,2,b,0,198|Pat Cummins:0,2,b,0,192|Mitchell Starc:0,2,d,1,197|Nathan Lyon:0,1,b,0,181|Josh Hazlewood:0,2,b,1,196|Scott Boland:6,2,d,1,189|Beau Webster:0,2,b,1,200|Marnus Labuschagne:0,2,l,0,180|Mitchell Marsh:0,2,b,2,193|Glenn Maxwell:6,2,b,2,182|Tim David:6,2,d,1,196|Marcus Stoinis:6,3,d,2,185|Adam Zampa:0,4,b,2,175|Alex Carey:0,2,b,0,182|Josh Inglis:0,2,g,1,178|Sam Konstas:6,3,d,0,190
KL Rahul:4,2,k,3,180|Shubman Gill:1,2,k,1,178|Rishabh Pant:2,3,k,1,170|Ravindra Jadeja:2,2,k,3,173|Yashasvi Jaiswal:4,2,k,1,182|Mohammed Siraj:4,2,k,2,178|Jasprit Bumrah:4,2,k,2,178|Rohit Sharma:1,2,k,2,173|Virat Kohli:1,2,k,3,175|Shreyas Iyer:1,3,k,2,178|Hardik Pandya:4,1,k,2,183|Axar Patel:4,2,k,2,183|Suryakumar Yadav:4,2,k,2,180|Sanju Samson:4,2,k,2,178|Arshdeep Singh:2,5,k,2,190|Varun Chakaravarthy:4,3,k,2,180|Washington Sundar:4,2,k,1,185|Kuldeep Yadav:4,2,k,1,168|Abhishek Sharma:1,2,k,1,178|Shivam Dube:4,2,k,2,183|Tilak Varma:4,3,k,1,180|Prasidh Krishna:4,2,k,1,188
Zak Crawley:0,2,b,0,196|Ben Duckett:0,2,g,3,170|Joe Root:0,2,l,0,183|Harry Brook:0,2,b,1,182|Ben Stokes:0,2,g,3,185|Jofra Archer:5,2,k,2,183|Shoaib Bashir:4,2,k,2,193|Mark Wood:0,2,b,1,183|Jos Buttler:0,2,b,1,180|Phil Salt:0,2,b,2,178|Will Jacks:0,2,b,1,185|Sam Curran:0,3,l,0,175|Adil Rashid:2,2,k,3,173|Brydon Carse:0,2,g,2,188|Ollie Pope:0,2,l,0,175|Gus Atkinson:0,2,b,1,188|Jacob Bethell:0,2,b,0,180
Kane Williamson:0,2,g,3,173|Devon Conway:0,2,b,1,180|Rachin Ravindra:4,3,k,1,180|Daryl Mitchell:0,2,b,1,190|Glenn Phillips:0,2,b,1,178|Mitchell Santner:0,2,b,1,185|Kyle Jamieson:0,2,b,1,203|Will O'Rourke:0,2,b,0,193|Ajaz Patel:4,2,k,3,170|Lockie Ferguson:0,2,b,4,180|Ish Sodhi:2,2,k,3,188|Matt Henry:0,2,b,1,183|Tom Latham:0,2,b,0,170|Finn Allen:0,2,g,1,180
Aiden Markram:0,2,b,1,185|Temba Bavuma:5,1,k,2,162|Marco Jansen:0,2,l,0,206|Keshav Maharaj:4,2,k,2,178|Kagiso Rabada:5,1,k,1,191|Lungi Ngidi:7,1,k,1,193|Senuran Muthusamy:4,2,k,1,178|Quinton de Kock:0,2,b,1,170|Dewald Brevis:0,2,b,0,180|Reeza Hendricks:3,1,k,1,180|David Miller:0,2,b,1,183|Anrich Nortje:0,2,b,0,188|Ryan Rickelton:0,2,b,1|Wiaan Mulder:0,2,b,1|Tristan Stubbs:0,2,b,1|David Bedingham:0,2,b,1|Kyle Verreynne:0,2,b,1|Simon Harmer:0,2,b,2|Matthew Breetzke:0,2,b,0|Corbin Bosch:0,2,b,1,190|George Linde:0,2,b,1
Shai Hope:5,1,k,2,178|Jason Holder:5,1,k,1,201|Gudakesh Motie:4,2,k,1,180|Alick Athanaze:3,2,k,1|Shimron Hetmyer:5,2,k,1,170|Rovman Powell:7,1,k,1,185|Shamar Joseph:7,2,k,1,180|Alzarri Joseph:7,1,k,1,193|Kemar Roach:7,0,k,1,173|Brandon King:3,2,k,2|Akeal Hosein:5,2,k,2|Keacy Carty:5,1,k,1,188
Babar Azam:1,2,k,2,180|Mohammad Rizwan:1,2,k,3,170|Shaheen Shah Afridi:1,2,k,1,198|Naseem Shah:2,2,k,1,183|Haris Rauf:2,2,k,2,180|Abrar Ahmed:2,2,k,2|Fakhar Zaman:1,2,k,1,180|Noman Ali:2,2,k,3|Sajid Khan:1,2,k,4
Matheesha Pathirana:3,4,k,1,178|Wanindu Hasaranga:3,2,k,1,170|Maheesh Theekshana:3,2,k,2,175|Kusal Mendis:3,2,k,1,170|Dushmantha Chameera:3,2,k,1,180
Mushfiqur Rahim:2,2,k,1,160|Mominul Haque:4,2,k,1,162|Mustafizur Rahman:4,2,k,1,180|Taskin Ahmed:2,2,k,2,188|Nahid Rana:3,2,k,0,188
Rashid Khan:1,2,k,2,170|Mohammad Nabi:1,2,k,2,180|Noor Ahmad:1,3,k,1,175|Rahmanullah Gurbaz:1,2,k,2,175|Fazalhaq Farooqi:1,2,k,1,185
Paul Stirling:0,2,b,2,178|Mark Adair:0,2,g,3,188|Barry McCarthy:0,2,b,2|Josh Little:0,2,b,1,188
Brian Bennett:0,2,b,0|Ben Curran:0,2,l,1|Craig Ervine:0,2,b,1|Sean Williams:0,2,b,2|Brendan Taylor:0,2,b,1|Ryan Burl:0,2,b,1|Brad Evans:0,2,b,1|Sikandar Raza:2,2,k,2,180|Blessing Muzarabani:7,1,k,0,203|Richard Ngarava:7,1,k,1,196`;
const HAIR = { k: '#17110d', d: '#2a1c13', b: '#4a3020', l: '#8f6b42', g: '#74422a' };
const T = {}; for (const s of L.split(/[|\n]/)) { const [n, v] = s.split(':'); T[n] = v.split(','); }
export function hash(s) { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h ^ (h >>> 13)) >>> 0; }

const TONE = { Light: [0, 0, 6], Medium: [1, 6], Brown: [2, 4, 4], Dark: [3, 5, 7] }; // skin colours used in MalePlayers.csv
// what a player looks like before anyone edits them
export function baseLook(p, tid) {
  const x = csvExtra(p), tone = x && TONE[x.skin];
  const nat = p.nat || (x && x.nat) || tid, h = hash(p.name), t = T[p.name], b = BIAS[nat] || [0, 1, 2, 4, 5], fair = ['AUS', 'ENG', 'NZ', 'IRE'].includes(nat);
  const skin = tone ? (t && tone.includes(+t[0]) ? +t[0] : tone[h % tone.length]) : t ? +t[0] : b[h % b.length], light = skin === 0 || skin === 6;
  const hair = t ? t[2] : light && (fair || nat === 'SA' || nat === 'ZIM') ? 'bbdlg'[(h >>> 4) % 5] : 'k';
  const dark = skin === 5 || skin === 7;
  return { skin: SKINS[skin], hs: t ? +t[1] : dark ? [0, 1, 1, 2][(h >>> 6) % 4] : [1, 2, 2, 3, 2][(h >>> 6) % 5], hair: (x && x.hair) || HAIR[hair],
    beard: t ? +t[3] : fair ? [0, 0, 1, 1, 2][(h >>> 9) % 5] : [0, 1, 1, 2, 3][(h >>> 9) % 5],
    cm: x && x.cm ? x.cm : t && t[4] ? +t[4] : 174 + ((h >>> 12) % 17) + (p.role === 'BOWL' && /F/.test(p.style || '') ? 5 : 0), build: Math.round(96 + (h >>> 3) % 9) / 100, longSleeve: false, seed: h };
}
export const LOOK_KEYS = ['skin', 'hs', 'hair', 'beard', 'cm', 'build', 'longSleeve', 'seed'];
export function lookFor(p, tid) { return { ...baseLook(p, tid), ...p.look }; } // p.look: set in the player editor
export const shirtName = p => (p.shirt || p.name.split(' ').slice(-1)[0] || '').toUpperCase();
// everything needed to draw a player in their team's kit; whites for Tests
export function kitOf(t, p, test) {
  return { shirt: test ? '#f4f3ee' : t.kit[0], pants: test ? '#efeee6' : t.kit[2], trim: t.kit[1], capColor: t.cap, ...lookFor(p, t.id),
    num: p.num, name: shirtName(p), team: (t.div != null ? t.name.split(' ').pop() : t.name).toUpperCase(), seedTeam: hash(t.id) };
}
