// Same move packet and weighted vote model as local404/moves.py. No remote model.
const prefix = '404-DANCE:';
export function validate(m) {
  if (!m || Object.keys(m).sort().join(',') !== 'name,parent,steps,v' || m.v !== 1 ||
      typeof m.name !== 'string' || !/^[\p{L}\p{N}_ '!?&.-]{1,40}$/u.test(m.name) ||
      !m.name.trim() || !Number.isInteger(m.parent) || m.parent < 0 || m.parent >= 1e9 ||
      !Array.isArray(m.steps) || !m.steps.length || m.steps.length > 8 ||
      m.steps.some(i => !Number.isInteger(i) || i < 0 || i >= 60))
    throw Error('Use a short name, simple punctuation and one to eight steps.');
  return {v: 1, name: m.name.trim(), steps: m.steps, parent: m.parent};
}
export function encode(m) {
  const bytes = new TextEncoder().encode(JSON.stringify(validate(m)));
  return prefix + btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_');
}
export function decode(code) {
  try {
    if (!/^404-DANCE:[A-Za-z0-9_-]{1,1014}={0,2}$/.test(code) || code.length > 1024) throw Error();
    const raw = atob(code.slice(prefix.length).replaceAll('-','+').replaceAll('_','/'));
    return validate(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(raw, x => x.charCodeAt(0)))));
  } catch { throw Error('Paste one complete Tiny Dancer move code.'); }
}
export function readBoard(issues) {
  const posts = [];
  for (const issue of issues) {
    try {
      if (issue.pull_request || !issue.title.startsWith('[Move] ') || issue.body.length > 8192 ||
          !Number.isInteger(issue.number) || issue.number <= 0 || issue.number >= 1e9 ||
          !/^[a-z0-9-]{1,39}$/i.test(issue.user.login)) continue;
      const codes = issue.body.split('\n').map(s=>s.trim()).filter(s=>s.startsWith(prefix));
      if (codes.length === 1) posts.push({move:decode(codes[0]),author:issue.user.login,
        number:issue.number,applause:+issue.reactions?.['+1']||0,comments:+issue.comments||0});
    } catch { /* Skip malformed public posts. */ }
  }
  return posts;
}
export function train(examples, {style,tempo,energy}) {
  const genre = 'flamenco salsa reggae swing blues disco street rock groove'.split(' ').indexOf(style);
  const weights = Array.from({length:60}, (_, id) => {
    let score = 0, support = 1;
    for (const [step, [g,t,e], vote] of examples.slice(-512)) {
      const same = +(step%4 === id%4) + +(Math.floor(step/4)%5 === Math.floor(id/4)%5)
        + +(Math.floor(step/20) === Math.floor(id/20));
      const weight = (genre === g ? 1 : .2) * (same/3)**5 *
        Math.exp(-.24*Math.abs(Math.round(tempo/30)-t) - .35*Math.abs(Math.round(energy*4)-e));
      score += vote*weight;
      support += weight;
    }
    return Math.exp(5*score/support);
  });
  const steps = [];
  for (let j=0;j<4;j++) {
    let choice = Math.random()*weights.reduce((a,b)=>a+b);
    const id = weights.findIndex(w => (choice -= w) < 0);
    steps.push(id);
    weights[id] = 0;
  }
  return {steps,n:examples.length};
}

export function picks(tracks, {seed, exclude, surprise}) {
  const skip = new Set([...exclude,seed]);
  const base = tracks.find(t => t.id === seed);
  if (!base) return [];
  // Mirror local404.library.recommend, including artist diversity and negative feedback.
  function centroid(key) {
    const group = tracks.filter(t=>t.vec && t[key]);
    return group[0]?.vec.map((_,i)=>group.reduce((acc,t)=>acc+t.vec[i],0)/group.length);
  }
  const liked = centroid('liked'), passed = centroid('passed');
  function near(a,b) {
    return a && b ? Math.exp(-2.8*Math.sqrt(a.reduce((acc,x,i)=>acc+(x-b[i])**2,0))) : 0;
  }
  const ranked = tracks.filter(t=>!skip.has(t.id) && !t.passed).map(t=>{
    const match = near(t.vec,base.vec);
    const genre = t.genre===base.genre && t.genre!=='Untagged';
    const artist = t.artist===base.artist && t.artist!=='Unknown artist';
    const taste = .48*near(t.vec,liked) - .54*near(t.vec,passed);
    const score = surprise ? taste+.28*!!t.vec-.48*match-.15*artist :
      match+.15*genre+.09*artist+taste+.1*t.liked;
    const why = surprise && t.vec && base.vec ? 'Further from this sound' :
      match>.35 ? 'Similar sound' : taste>.12 ? 'Close to your likes' :
      genre ? 'Same genre' : artist ? 'Same artist' : t.sound || 'In your collection';
    return {id:t.id,why,artist:t.artist,score:score-.035*Math.min(t.plays,10)};
  });
  const result=[];
  while (ranked.length && result.length<12) {
    const best=ranked.reduce((a,b)=>b.score>a.score?b:a);
    result.push({id:best.id,why:best.why});
    ranked.splice(ranked.indexOf(best),1);
    for(const row of ranked) if(row.artist===best.artist) row.score-=.32;
  }
  return result;
}
