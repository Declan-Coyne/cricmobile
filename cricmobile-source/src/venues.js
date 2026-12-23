// The grounds. Each one is a short description that stands.js turns into a stadium. They are impressions, not surveys.
// plan: 24 blocks going round the ground, starting behind the batter as you see it when batting.
//   .  open (trees)   b  grass bank   s  small stand   m  single tier   d  two tiers   D  big two tiers   t  three tiers   p  pavilion
// roof: which blocks are covered and how (flat, sail, gable, curve), rc is the roof colour, seats are the seat colours
// back: what is on the horizon, trees: kind of tree, lights: mast, tee, ring or none (temporary lights come in at night)
const V = {
  arena: { name: 'CricMobile Arena', city: 'Home of the game', c: '', plan: 'DDDDDDDDDDDDDDDDDDDDDDDD', roof: { D: 'flat' }, rc: '#e8ecf2', seats: ['#3b5f9e', '#30507f'], back: ['city'], lights: 'mast' },
  // Australia
  mcg: { name: 'Melbourne Cricket Ground', city: 'Melbourne', c: 'AUS', plan: 'tttttttttttttttttttttttt', roof: { t: 'flat' }, rc: '#dfe5ea', seats: ['#4c6078', '#3f5268'], back: ['trees', 'city'], lights: 'mast', trees: 'round' },
  scg: { name: 'Sydney Cricket Ground', city: 'Sydney', c: 'AUS', plan: 'ddddDDDDDDDDssppsppsdddd', roof: { d: 'sail', D: 'flat', s: 'gable', p: 'gable' }, rc: '#f1f3f0', pav: '#3f7d5c', seats: ['#2f7a55', '#276a49'], back: ['trees', 'city'], lights: 'tee', trees: 'round', marks: [['clock', 13.5]] },
  gabba: { name: 'The Gabba', city: 'Brisbane', c: 'AUS', plan: 'DDDDDDDDDDDDDDDDDDDDDDDD', roof: { D: 'sail' }, rc: '#f4f4ee', seats: ['#2d6fb5', '#d9a62a', '#a8324a', '#3c8f57'], back: ['city'], lights: 'mast' },
  adelaide: { name: 'Adelaide Oval', city: 'Adelaide', c: 'AUS', plan: 'bbDDDDDDDddDDDDDDDDDbbbb', roof: { D: 'sail', d: 'sail' }, rc: '#ffffff', seats: ['#8d9aa6', '#7e8b97'], back: ['trees', 'hills'], lights: 'mast', trees: 'round', marks: [['manual', 22.2], ['spire', 1.3]] },
  perth: { name: 'Perth Stadium', city: 'Perth', c: 'AUS', plan: 'tttttttttttttttttttttttt', roof: { t: 'curve' }, rc: '#f6f3ec', fascia: '#8a5a2b', seats: ['#8d7a63', '#6f6152'], back: ['trees', 'city'], lights: 'ring', trees: 'round' },
  hobart: { name: 'Bellerive Oval', city: 'Hobart', c: 'AUS', plan: 'bbbDDDDssssddddsssssbbbb', roof: { D: 'curve', d: 'flat', s: 'gable' }, rc: '#cfd8dc', seats: ['#51327a', '#6b4a94'], back: ['mount', 'trees'], lights: 'mast', trees: 'round' },
  // England
  lords: { name: "Lord's", city: 'London', c: 'ENG', plan: 'mddmDDddssspppsssddDDmdd', roof: { d: 'sail', D: 'sail', s: 'gable', p: 'gable' }, rc: '#fafafa', pav: '#a4553c', seats: ['#f0f0ec', '#dfe3e0'], back: ['trees', 'city'], lights: 'mast', trees: 'round', marks: [['pod', 0]], mow: 'slope' },
  oval: { name: 'The Oval', city: 'London', c: 'ENG', plan: 'dDDDDDdssssspppssssddddd', roof: { D: 'curve', d: 'flat', p: 'gable' }, rc: '#eef2f4', pav: '#9b4b38', seats: ['#e8e8e6', '#2c3e63'], back: ['trees', 'city'], lights: 'mast', trees: 'round', marks: [['gas', 21.5]], mow: 'check' },
  edgbaston: { name: 'Edgbaston', city: 'Birmingham', c: 'ENG', plan: 'mmmmddddDDDDDDDDddmmmmmm', roof: { D: 'flat', d: 'flat' }, rc: '#3c4650', seats: ['#2b59a8', '#e6b422'], back: ['trees'], lights: 'tee', trees: 'round', mow: 'check' },
  headingley: { name: 'Headingley', city: 'Leeds', c: 'ENG', plan: 'DDDDsssssssmmmmssssssddd', roof: { D: 'curve', d: 'flat' }, rc: '#d8dde0', seats: ['#2e5d9f', '#e9e9e9'], back: ['trees', 'hills'], lights: 'mast', trees: 'round' },
  trentbridge: { name: 'Trent Bridge', city: 'Nottingham', c: 'ENG', plan: 'mdddmmmssppppssmmmmddddm', roof: { d: 'sail', m: 'curve', p: 'gable' }, rc: '#f2f4f3', pav: '#b06a4a', seats: ['#d8b23a', '#2f6b4a'], back: ['trees'], lights: 'mast', trees: 'round', mow: 'rings' },
  // India
  eden: { name: 'Eden Gardens', city: 'Kolkata', c: 'IND', plan: 'DDDDDDDDDDDDDDDDDDDDDDDD', roof: { D: 'gable' }, rc: '#c9ced2', seats: ['#4a2f7a', '#c9a23a', '#3e6fb0'], back: ['trees', 'city'], lights: 'tee', trees: 'palm', haze: 1 },
  wankhede: { name: 'Wankhede Stadium', city: 'Mumbai', c: 'IND', plan: 'DDDDDDDDDDDDDDDDDDDDDDDD', roof: { D: 'curve' }, rc: '#ffffff', seats: ['#1f5fae', '#1a4f94'], back: ['sea', 'city'], lights: 'tee', trees: 'palm', haze: 1, soil: 1 },
  ahmedabad: { name: 'Narendra Modi Stadium', city: 'Ahmedabad', c: 'IND', plan: 'tttttttttttttttttttttttt', roof: { t: 'sail' }, rc: '#f7f7f2', seats: ['#e0702a', '#2f8fc4', '#e8b53a'], back: ['city'], lights: 'ring', haze: 1 },
  bengaluru: { name: 'M. Chinnaswamy Stadium', city: 'Bengaluru', c: 'IND', plan: 'ddddddddddddpppddddddddd', roof: { d: 'flat', p: 'gable' }, rc: '#8fa3b0', pav: '#b7a184', seats: ['#c9443a', '#2a7a4e', '#d7a733'], back: ['trees', 'city'], lights: 'tee', trees: 'round' },
  chennai: { name: 'M. A. Chidambaram Stadium', city: 'Chennai', c: 'IND', plan: 'DDmDDmDDmDDmDDmDDmDDmDDm', roof: { D: 'sail' }, rc: '#fbfbf6', seats: ['#e8c52e', '#d8b41f'], back: ['sea', 'trees'], lights: 'tee', trees: 'palm', dry: 1 },
  dharamshala: { name: 'HPCA Stadium', city: 'Dharamshala', c: 'IND', plan: 'ssssmmmmsssspppssssmmmms', roof: { m: 'flat', p: 'gable' }, rc: '#b5342b', pav: '#d9c39a', seats: ['#c63b3b', '#2f69b0', '#e4b93a'], back: ['snow', 'hills', 'trees'], lights: 'mast', trees: 'pine' },
  // New Zealand
  basin: { name: 'Basin Reserve', city: 'Wellington', c: 'NZ', plan: 'bbbbbbbmmmmssbbbbbbbbbbb', roof: { m: 'gable', s: 'gable' }, rc: '#8a3b32', seats: ['#3f7a52', '#d9d9d2'], back: ['hills', 'trees'], lights: 'none', trees: 'round', marks: [['spire', 4]] },
  hagley: { name: 'Hagley Oval', city: 'Christchurch', c: 'NZ', plan: 'bbbb.bbbbb.pppp.bbbbb.bb', roof: { p: 'sail' }, rc: '#ffffff', pav: '#dcdcd4', seats: ['#e6e6e0'], back: ['trees', 'hills'], lights: 'mast', trees: 'round' },
  // South Africa
  newlands: { name: 'Newlands', city: 'Cape Town', c: 'SA', plan: 'mmmbbddddDDDDddddmmbbmmm', roof: { D: 'flat', d: 'flat', m: 'gable' }, rc: '#e9ecec', seats: ['#2d5f9a', '#d8dcdf'], back: ['table', 'trees'], lights: 'mast', trees: 'pine' },
  wanderers: { name: 'The Wanderers', city: 'Johannesburg', c: 'SA', plan: 'DDDDDDDDDDmmmmmmDDDDDDDD', roof: { D: 'flat' }, rc: '#c2c9cc', seats: ['#b13a34', '#d9b23c', '#3a6f4a'], back: ['trees', 'city'], lights: 'tee', trees: 'round', dry: 1 },
  centurion: { name: 'Centurion Park', city: 'Centurion', c: 'SA', plan: 'bbbbbbbbDDDDDDDDbbbbbbbb', roof: { D: 'sail' }, rc: '#ffffff', seats: ['#2e64a5', '#254f86'], back: ['trees', 'hills'], lights: 'mast', trees: 'round', dry: 1 },
  // West Indies
  kensington: { name: 'Kensington Oval', city: 'Bridgetown', c: 'WI', plan: 'DDDDbbdddddDDDDddddbbbDD', roof: { D: 'curve', d: 'sail' }, rc: '#f3f6f7', seats: ['#2c6fc0', '#e9c13a'], back: ['sea', 'trees'], lights: 'mast', trees: 'palm' },
  sabina: { name: 'Sabina Park', city: 'Kingston', c: 'WI', plan: 'mmmDDDDmmmssssssmmmDDmmm', roof: { D: 'flat', m: 'gable' }, rc: '#d5dbd8', seats: ['#2a7a3e', '#e6c52c', '#20242a'], back: ['mountains', 'trees'], lights: 'mast', trees: 'palm' },
  portofspain: { name: "Queen's Park Oval", city: 'Port of Spain', c: 'WI', plan: 'sssmmmddddpppddddmmmssss', roof: { m: 'gable', d: 'gable', s: 'gable', p: 'gable' }, rc: '#b4463a', pav: '#e6dcc4', seats: ['#c03a34', '#e8e4da'], back: ['mountains', 'trees'], lights: 'mast', trees: 'palm' },
  // Pakistan, Sri Lanka, Bangladesh, Nepal
  lahore: { name: 'Gaddafi Stadium', city: 'Lahore', c: 'PAK', plan: 'ddddddddddddddpppddddddd', roof: { d: 'flat', p: 'flat' }, rc: '#e4ddd0', fascia: '#9a4a32', pav: '#a8553b', seats: ['#2b8a57', '#e6e6e0', '#d9a530'], back: ['trees', 'city'], lights: 'mast', trees: 'round', haze: 1 },
  karachi: { name: 'National Stadium', city: 'Karachi', c: 'PAK', plan: 'DDDDDDDDDDDDDDDDDDDDDDDD', roof: { D: 'sail' }, rc: '#fdfdfd', seats: ['#2f7fbf', '#3a9a62', '#d9d9d0'], back: ['city'], lights: 'mast', haze: 1, dry: 1 },
  galle: { name: 'Galle International Stadium', city: 'Galle', c: 'SL', plan: '...bbbsssmmpppmmsssbbb..', roof: { m: 'gable', s: null, p: 'gable' }, rc: '#a8482f', pav: '#f0e6cf', seats: ['#2d66b0', '#e8c43a'], back: ['sea'], lights: 'none', trees: 'palm', marks: [['fort', 0]], dry: 1 },
  colombo: { name: 'R. Premadasa Stadium', city: 'Colombo', c: 'SL', plan: 'DDDDDDDDDDDDDDDDDDDDDDDD', roof: { D: 'gable' }, rc: '#5d7f9a', seats: ['#24539b', '#e3bd34', '#a8323c'], back: ['trees', 'city'], lights: 'tee', trees: 'palm', haze: 1 },
  mirpur: { name: 'Sher-e-Bangla Stadium', city: 'Dhaka', c: 'BAN', plan: 'dddddddddddddddddddddddd', roof: { d: 'gable' }, rc: '#3d7f62', seats: ['#c23b3b', '#237a4d', '#e2b438'], back: ['city'], lights: 'tee', haze: 1, soil: 1 },
  kirtipur: { name: 'Tribhuvan University Ground', city: 'Kirtipur', c: 'NEP', plan: 'bbbbbbbbbbbpppsbbbbbbbbb', roof: { p: 'gable' }, rc: '#9d4632', pav: '#c98b62', seats: ['#b93c33'], back: ['snow', 'hills', 'trees'], lights: 'none', trees: 'pine' },
  // Elsewhere
  dubai: { name: 'Dubai International Stadium', city: 'Dubai', c: 'UAE', plan: 'DDDDDDDDDDDDDDDDDDDDDDDD', roof: { D: 'curve' }, rc: '#ffffff', seats: ['#d8703a', '#e8b85a', '#5f86a8'], back: ['towers'], lights: 'ring', sand: 1 },
  sharjah: { name: 'Sharjah Cricket Stadium', city: 'Sharjah', c: 'UAE', plan: 'mmmmmmmmmddpppddmmmmmmmm', roof: { m: 'gable', d: 'flat', p: 'flat' }, rc: '#d9d2c2', pav: '#e6dcc6', seats: ['#2c7fae', '#d8c9a4'], back: ['city'], lights: 'tee', trees: 'palm', sand: 1, dry: 1 },
  malahide: { name: 'The Village', city: 'Malahide, Dublin', c: 'IRE', plan: '..ss..bb.ssppss.bb..ss..', roof: { p: 'gable' }, rc: '#5a6068', pav: '#c9c2b0', seats: ['#2f8a5a', '#e4e4de'], back: ['trees'], lights: 'none', trees: 'round' },
  harare: { name: 'Harare Sports Club', city: 'Harare', c: 'ZIM', plan: 'bb.ssss.bbppp.ssss..bbbb', roof: { s: 'gable', p: 'gable' }, rc: '#6b7f4c', pav: '#d6c5a2', seats: ['#2c7a46', '#d8b83a'], back: ['trees', 'hills'], lights: 'none', trees: 'round', dry: 1 },
  dallas: { name: 'Grand Prairie Stadium', city: 'Dallas', c: 'USA', plan: 'sssssbbbmmmmmmmmmbbbssss', roof: { m: 'flat' }, rc: '#39434f', seats: ['#2a3f73', '#b83640'], back: ['trees', 'city'], lights: 'mast', trees: 'round' },
  green: { name: 'The Village Green', city: 'Club ground', c: '', plan: '........b..pp..b........', roof: { p: 'gable' }, rc: '#7c4a34', pav: '#f3efe4', seats: ['#8a6a48'], back: ['hills', 'trees'], lights: 'none', trees: 'round', marks: [['spire', 1.6]], mow: 'plain' },
};
for (const k in V) V[k].id = k;
export const VENUES = V;
export const COUNTRIES = { AUS: 'Australia', ENG: 'England', IND: 'India', NZ: 'New Zealand', SA: 'South Africa', WI: 'West Indies', PAK: 'Pakistan', SL: 'Sri Lanka', BAN: 'Bangladesh', NEP: 'Nepal', UAE: 'United Arab Emirates', IRE: 'Ireland', ZIM: 'Zimbabwe', USA: 'United States', '': 'Anywhere' };

// league sides that have a home here
const HOME = { CSK: 'chennai', MI: 'wankhede', BC: 'bengaluru', KKR: 'eden', GT: 'ahmedabad', PBKS: 'dharamshala', PRS: 'perth', SYS: 'scg', SYT: 'scg', MLS: 'mcg', MLR: 'mcg', BRH: 'gabba', ADS: 'adelaide', HBH: 'hobart', LHQ: 'lahore', KRK: 'karachi', TKR: 'portofspain', BT: 'kensington', JK: 'sabina', CTH: 'newlands', JR: 'wanderers', PPW: 'centurion', AFG: 'sharjah', SCO: 'malahide', NED: 'malahide', JER: 'green', OMA: 'dubai', QAT: 'dubai', KUW: 'sharjah', CAN: 'dallas', NAM: 'centurion', KEN: 'harare', UGA: 'harare', HER: 'kensington', STG: 'hagley', VIP: 'dubai', RAM: 'edgbaston', KES: 'gabba', WOL: 'headingley', FAL: 'centurion', ASH: 'trentbridge', COB: 'harare', MAR: 'malahide', PEL: 'sabina', HWK: 'kirtipur', RAI: 'dallas', BDG: 'basin', EGL: 'green', SCN: 'galle' };
const LEAGUE = { IPL: 'IND', BBL: 'AUS', PSL: 'PAK', CPL: 'WI', SA20: 'SA', BPL: 'BAN' };
const num = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
// where a side plays at home; n moves a tour around the country's grounds
export function homeVenue(tid, team, n = 0) {
  if (HOME[tid]) return HOME[tid];
  const c = LEAGUE[team && team.cat] || tid, L = Object.keys(V).filter(k => V[k].c === c);
  if (L.length) return L[((c === tid ? 0 : num(tid)) + n) % L.length];
  return 'arena';
}
export const venueOf = id => V[id] || V.arena;
