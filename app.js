function analyze(kind, index) {
  if (kind === 'score') {
    const overs = sample.overs[index];
    const total = overs.reduce((sum, runs) => sum + runs, 0);
    return {source: 'Match events', title: total + ' runs in six overs', note: 'Each bar shows the runs scored in one over.', columns: ['Over', 'Runs'], rows: overs.map((runs, i) => ['Over ' + (i + 1), runs])};
  }
  if (kind === 'auction') {
    const totals = new Map();
    for (const [role, price] of sample.purchases[index]) totals.set(role, (totals.get(role) || 0) + price);
    const rows = [...totals].sort((a, b) => b[1] - a[1]);
    return {source: 'Auction purchases', title: rows[0][0] + ' leads at ' + rows[0][1] + ' credits', note: 'Winning prices grouped by player role. Credits are fictional auction units.', columns: ['Role', 'Credits'], rows};
  }
  const speeds = sample.speeds[index];
  const known = speeds.filter(v => v !== null);
  const mean = known.reduce((sum, speed) => sum + speed, 0) / known.length;
  return {source: 'Tracking observations', title: mean.toFixed(1) + ' km/h average', note: 'Speed available for ' + known.length + ' of ' + speeds.length + ' deliveries. The average uses recorded speeds only.', columns: ['Delivery', 'Speed (km/h)'], rows: speeds.map((speed, i) => ['Ball ' + (i + 1), speed])};
}
function render() {
  const el = id => document.getElementById(id);
  const result = analyze(el('question').value, el('club').selectedIndex);
  el('source').textContent = result.source;
  el('answer').textContent = result.title;
  el('detail').textContent = result.note;
  const max = Math.max(...result.rows.map(row => row[1] || 0));
  el('head').innerHTML = '<tr>' + result.columns.map(name => '<th scope="col">' + name + '</th>').join('') + '</tr>';
  // Labels and numbers below come exclusively from bundled fixtures.
  el('rows').innerHTML = result.rows.map(([label, value]) => '<tr><th scope="row">' + label + '</th><td>' + (value ?? 'Missing') + '</td></tr>').join('');
  el('chart').innerHTML = result.rows.map(([label, value]) => '<div class="bar"><span>' + label + '</span><span class="track"><i style="width:' + (100 * value / max) + '%"></i></span><b>' + (value ?? 'Missing') + '</b></div>').join('');
}
document.querySelectorAll('select').forEach(select => select.addEventListener('change', render));
render();
