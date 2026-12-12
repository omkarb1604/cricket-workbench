// Deliberately fictional, reproducible observations. One row per legal ball.
// Each match contains 20 sampled overs split between the two batting clubs.
const players = ["Virat Kohli", "Arun Kohli", "Eli Moss", "Tara Shah", "Noor Finn", "Ira Cole"];
function seed(db) {
  db.run('CREATE TABLE balls(match_id INTEGER, season INTEGER, club TEXT, batter TEXT, phase TEXT, runs INTEGER, speed REAL)');
  let state = 81921;
  const random = () => ((state = (Math.imul(1664525,state)+1013904223) >>> 0) / 4294967296);
  const insert = db.prepare('INSERT INTO balls VALUES (?,?,?,?,?,?,?)');
  db.run('BEGIN');
  for (let match=0; match<24; match++) {
    for (let over=1; over<=20; over++) {
      for (let ball=0; ball<6; ball++) {
        const side=(over+match)%2;
        const player=side*3+Math.floor(random()*3);
        const phase=over<=6?'Powerplay':over<=15?'Middle':'Death';
        const attacking=phase==='Death'||player===1;
        const outcomes=attacking?[0,0,1,1,2,4,4,6]:[0,0,0,1,1,1,2,4];
        const runs=outcomes[Math.floor(random()*outcomes.length)];
        const speed=random()<(phase==='Death'?0.32:0.12)?null:Math.round((113+random()*28)*10)/10;
        insert.run([match+1,2023+Math.floor(match/8),side?'Orchard':'Harbour',players[player],phase,runs,speed]);
      }
    }
  }
  insert.free();db.run('COMMIT');
}
