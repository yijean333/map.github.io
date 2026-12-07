/* 東海監視器警報：與原有牛牛、Discord 按鈕分開，不修改其事件。 */
(() => {
  'use strict';
  const URL = 'https://yijean333.github.io/backend/map_violations.json';
  const REFRESH_MS = 60000;
  const markers = new Map();
  let snapshot = null;
  let sidebarId = null;
  let loading = false;
  let failed = false;
  const sidebar = document.getElementById('sidebar');
  const status = L.control({position: 'bottomleft'});
  let statusNode;
  status.onAdd = () => {
    statusNode = L.DomUtil.create('div');
    Object.assign(statusNode.style, {background: 'white', padding: '6px 10px', color: '#222',
      borderRadius: '4px', boxShadow: '0 1px 5px #777', maxWidth: '260px'});
    L.DomEvent.disableClickPropagation(statusNode);
    statusNode.textContent = '監視器資料載入中…';
    return statusNode;
  };
  status.addTo(map);

  const taipeiDate = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Taipei',
      year: 'numeric', month: '2-digit', day: '2-digit'}).formatToParts(new Date());
    const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}`;
  };
  const isToday = () => snapshot && snapshot.date === taipeiDate();
  const eventsFor = id => isToday() ? (snapshot.events[String(id)] || []) : [];
  const categoryName = c => ({wrong_way: '逆向行駛', collision: '車輛碰撞'}[c] || c);
  const timeText = value => new Date(value).toLocaleString('zh-TW', {timeZone: 'Asia/Taipei', hour12: false});
  const makeIcon = alert => L.divIcon({className: 'safepath-camera-marker',
    html: `<svg width="30" height="42" viewBox="0 0 30 42" aria-hidden="true"><path d="M15 40C12 34 1 23 1 15a14 14 0 1 1 28 0c0 8-11 19-14 25z" fill="${alert ? '#d62828' : '#808080'}" stroke="#fff" stroke-width="1.5"/><circle cx="15" cy="15" r="5" fill="white"/></svg>`,
    iconSize: [30, 42], iconAnchor: [15, 40], popupAnchor: [0, -36]});
  const grayIcon = makeIcon(false), redIcon = makeIcon(true);
  const append = (parent, tag, text) => {
    const el = document.createElement(tag); el.textContent = text; parent.appendChild(el); return el;
  };

  function popupFor(camera) {
    const root = document.createElement('div');
    append(root, 'b', camera.name);
    const events = eventsFor(camera.id);
    if (!isToday()) append(root, 'div', '尚未取得今日資料，無法確認警報狀態');
    else if (!events.length) append(root, 'div', '今天尚未記錄警報');
    else {
      append(root, 'div', `今日警報：${events.length} 筆`);
      append(root, 'div', `最新：${categoryName(events[0].category)}`);
      append(root, 'div', timeText(events[0].time));
      const btn = append(root, 'button', '查看全部');
      btn.className = 'view-all-btn';
      btn.addEventListener('click', () => showEvents(camera));
    }
    if (failed) append(root, 'small', '更新失敗，可能不是最新資料');
    return root;
  }

  function showEvents(camera) {
    sidebarId = camera.id;
    sidebar.replaceChildren();
    append(sidebar, 'h2', `${camera.name} 警報紀錄`);
    if (failed) append(sidebar, 'p', '更新失敗，以下可能不是最新資料');
    const events = eventsFor(camera.id);
    if (!isToday()) append(sidebar, 'p', '尚未取得今日資料');
    else if (!events.length) append(sidebar, 'p', '今天尚未記錄警報');
    for (const event of events) {
      const item = append(sidebar, 'div', ''); item.className = 'violation-item';
      append(item, 'div', `時間：${timeText(event.time)}`);
      append(item, 'div', `事件：${categoryName(event.category)}`);
      if (typeof event.image_url === 'string' && event.image_url.startsWith('https://')) {
        const img = document.createElement('img'); img.src = event.image_url; img.alt = '事件影像';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', () => {img.remove(); append(item, 'small', '影像連結已失效或無法讀取');});
        item.appendChild(img);
      }
    }
    sidebar.style.display = 'block';
  }

  map.on('click', () => { sidebarId = null; });
  function redraw() {
    if (!snapshot) return;
    const active = new Set(snapshot.cameras.map(c => c.id));
    for (const [id, entry] of markers) {
      if (!active.has(id)) { map.removeLayer(entry.marker); markers.delete(id); }
    }
    for (const camera of snapshot.cameras) {
      const icon = eventsFor(camera.id).length ? redIcon : grayIcon;
      let entry = markers.get(camera.id);
      if (!entry) {
        const marker = L.marker([camera.lat, camera.lng], {icon}).addTo(map);
        marker.bindPopup(popupFor(camera));
        entry = {marker, icon}; markers.set(camera.id, entry);
      } else {
        entry.marker.setLatLng([camera.lat, camera.lng]);
        if (entry.icon !== icon) { entry.marker.setIcon(icon); entry.icon = icon; }
        entry.marker.setPopupContent(popupFor(camera));
      }
    }
    if (sidebarId !== null && sidebar.style.display === 'block') {
      const camera = snapshot.cameras.find(c => c.id === sidebarId);
      if (camera) showEvents(camera); else {sidebar.style.display = 'none'; sidebarId = null;}
    }
  }

  async function refresh() {
    if (loading) return;
    loading = true;
    try {
      const res = await fetch(`${URL}?t=${Date.now()}`, {cache: 'no-store'});
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.schema_version !== 1 || !Array.isArray(data.cameras) || !data.events || typeof data.date !== 'string') {
        throw new Error('資料格式錯誤');
      }
      snapshot = data; failed = false;
      statusNode.textContent = isToday() ? '灰：未記錄警報｜紅：今日有警報' : '尚未取得今日資料，灰色不代表無警報';
    } catch (err) {
      failed = true;
      statusNode.textContent = '資料讀取失敗，監視器狀態可能過期';
      console.error('Map 同步資料讀取失敗', err);
    } finally {
      loading = false;
      redraw();
    }
  }
  refresh();
  setInterval(refresh, REFRESH_MS);
})();
