// input.js — mouse building (drag parts between nodes), keyboard driving, and the
// toolbar wiring. The mouse code only talks to the bridge API in parts.js, so the
// staged screenshots can build the same bridge by calling the same functions.
'use strict';

function createInput(state) {
  return {
    state: state,
    mouse: { x: 0, y: 0, down: false },
    drag: null,   // {tool, nodeA, x, y} while a build drag is in progress
    keys: {},

    // Canvas position -> game coordinates (canvas is 1280x720 logical).
    toGame: function (ev) {
      const rect = state.canvas.getBoundingClientRect();
      return {
        x: (ev.clientX - rect.left) * (1280 / rect.width),
        y: (ev.clientY - rect.top) * (720 / rect.height),
      };
    },

    onMouseDown: function (ev) {
      const st = this.state;
      st.audio.resume();
      const p = this.toGame(ev);
      this.mouse.x = p.x; this.mouse.y = p.y; this.mouse.down = true;
      if (st.mode !== 'build') return;
      const tool = st.tool;
      if (tool === 'eraser') {
        const gone = erasePartAt(st.bridge, p.x, p.y);
        if (gone) st.audio.playClick();
        return;
      }
      if (tool === 'crate' || tool === 'ball' || tool === 'barrel') {
        st.toys.push(spawnToy(st.world, tool, p.x, p.y));
        st.audio.playPlace();
        return;
      }
      if (tool === 'anchor') {
        const r = placeAnchor(st.bridge, st.terrain, p.x, p.y, st.budgetLeft());
        if (r.ok) st.audio.playPlace();
        else st.flash = r.reason;
        st.ui.refresh();
        return;
      }
      // Beam / rope / plank: start a drag from the nearest node, or a fresh joint.
      let nodeA = findNode(st.bridge, p.x, p.y, 34);
      if (!nodeA) {
        const s = snapToGrid(p.x, p.y, st.terrain.cliffY);
        // Fresh joints may not float in mid-air far from everything: they must be
        // within reach of an existing node or an anchor, otherwise bridges would
        // start from nothing.
        const near = findNode(st.bridge, s.x, s.y, 200);
        if (!near) { st.flash = 'Mulai dari titik jangkar atau ujung jembatan'; return; }
        nodeA = addNode(st.bridge, s.x, s.y, false);
      }
      this.drag = { tool: tool, nodeA: nodeA, x: p.x, y: p.y };
    },

    onMouseMove: function (ev) {
      const p = this.toGame(ev);
      this.mouse.x = p.x; this.mouse.y = p.y;
      if (this.drag) {
        this.drag.x = p.x; this.drag.y = p.y;
        this.updateGhost();
      }
    },

    onMouseUp: function (ev) {
      const st = this.state;
      this.mouse.down = false;
      if (!this.drag) return;
      const drag = this.drag;
      this.drag = null;
      st.ghost = null;
      if (st.mode !== 'build') return;
      const p = this.toGame(ev);
      const def = PART_DEFS[drag.tool];
      // End of the drag: snap to an existing node, or a fresh grid joint.
      let nodeB = findNode(st.bridge, p.x, p.y, 34);
      if (!nodeB) {
        const s = snapToGrid(p.x, p.y, st.terrain.cliffY);
        const len = Math.hypot(s.x - drag.nodeA.x, s.y - drag.nodeA.y);
        if (len < def.minLen || len > def.maxLen) {
          st.flash = len < def.minLen ? 'Terlalu pendek' : 'Terlalu panjang untuk ' + def.name;
          pruneOrphanNodes(st.bridge);
          st.ui.refresh();
          return;
        }
        nodeB = addNode(st.bridge, s.x, s.y, false);
      }
      const r = placePart(st.bridge, drag.tool, drag.nodeA, nodeB, st.budgetLeft());
      if (r.ok) {
        st.audio.playPlace();
      } else {
        st.flash = r.reason;
        pruneOrphanNodes(st.bridge);
      }
      st.ui.refresh();
    },

    updateGhost: function () {
      const st = this.state;
      const drag = this.drag;
      if (!drag) { st.ghost = null; return; }
      const def = PART_DEFS[drag.tool];
      const s = snapToGrid(drag.x, drag.y, st.terrain.cliffY);
      const nodeB = findNode(st.bridge, drag.x, drag.y, 34);
      const ex = nodeB ? nodeB.x : s.x, ey = nodeB ? nodeB.y : s.y;
      const len = Math.hypot(ex - drag.nodeA.x, ey - drag.nodeA.y);
      const ok = len >= def.minLen && len <= def.maxLen
        && (st.budgetLeft() == null || st.budgetLeft() >= def.cost);
      st.ghost = { x1: drag.nodeA.x, y1: drag.nodeA.y, x2: ex, y2: ey, ok: ok };
    },

    onKeyDown: function (ev) {
      const st = this.state;
      const k = ev.key.toLowerCase();
      this.keys[k] = true;
      if (k === ' ' || k === 'enter') {
        ev.preventDefault();
        if (st.mode === 'build') st.startDrive();
        else if (st.mode === 'title') st.startLevel(0);
      }
      if (k === 'g' && (st.mode === 'build' || st.mode === 'drive')) st.triggerQuake();
      if (k === 'm') st.toggleMute();
      if (k === 'escape' && st.mode === 'drive') st.backToBuild();
      if (k === 'r' && (st.mode === 'win' || st.mode === 'lose')) st.retryLevel();
    },

    onKeyUp: function (ev) {
      this.keys[ev.key.toLowerCase()] = false;
    },

    // Current driving intent from held keys: -1, 0 or 1, plus brake.
    driveIntent: function () {
      const k = this.keys;
      let t = 0;
      if (k['a'] || k['arrowleft']) t -= 1;
      if (k['d'] || k['arrowright']) t += 1;
      return { throttle: t, brake: !!(k['s'] || k['arrowdown']) };
    },

    attach: function () {
      const canvas = this.state.canvas;
      const self = this;
      canvas.addEventListener('mousedown', function (e) { self.onMouseDown(e); });
      window.addEventListener('mousemove', function (e) { self.onMouseMove(e); });
      window.addEventListener('mouseup', function (e) { self.onMouseUp(e); });
      window.addEventListener('keydown', function (e) { self.onKeyDown(e); });
      window.addEventListener('keyup', function (e) { self.onKeyUp(e); });
      // Toolbar buttons are plain DOM; wire them by id.
      const tools = ['beam', 'rope', 'plank', 'anchor', 'eraser', 'crate', 'ball', 'barrel'];
      for (const tool of tools) {
        const btn = document.getElementById('tool-' + tool);
        if (btn) btn.addEventListener('click', function () { self.state.setTool(tool); });
      }
      const bind = function (id, fn) {
        const el = document.getElementById(id);
        if (el) el.addEventListener('click', fn);
      };
      bind('btn-drive', function () { self.state.startDrive(); });
      bind('btn-quake', function () { self.state.triggerQuake(); });
      bind('btn-mute', function () { self.state.toggleMute(); });
      bind('btn-menu', function () { self.state.toTitle(); });
      bind('btn-restart', function () { self.state.retryLevel(); });
      bind('btn-start', function () { self.state.startLevel(0); });
      bind('btn-freeplay', function () { self.state.startFreePlay(); });
      bind('btn-next', function () { self.state.nextLevel(); });
      bind('btn-retry', function () { self.state.retryLevel(); });
      bind('btn-win-menu', function () { self.state.toTitle(); });
      bind('btn-lose-menu', function () { self.state.toTitle(); });
      const levels = document.querySelectorAll('[data-level]');
      levels.forEach(function (el) {
        el.addEventListener('click', function () {
          self.state.startLevel(parseInt(el.getAttribute('data-level'), 10));
        });
      });
    },
  };
}
