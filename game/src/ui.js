// ui.js — the DOM layer: toolbar, HUD (budget / timer / stars), title screen,
// win/lose screens and level select. The canvas draws the world; the DOM carries
// the words, because screenshots must read the goal and the budget at a glance.
'use strict';

function createUI(state) {
  const $ = function (id) { return document.getElementById(id); };
  return {
    state: state,

    refresh: function () {
      const st = this.state;
      const budget = st.budgetLeft();
      $('hud-level').textContent = st.terrain.level.name;
      if (budget == null) {
        $('hud-budget').textContent = 'Anggaran: ∞ bebas';
        $('budget-bar').style.width = '100%';
      } else {
        $('hud-budget').textContent = 'Anggaran: ' + budget + ' / ' + st.terrain.level.budget + ' bagian';
        $('budget-bar').style.width = Math.max(0, budget / st.terrain.level.budget * 100) + '%';
      }
      $('hud-trucks').textContent = st.trucksLeft > 0
        ? 'Truk: ' + (st.trucksCrossed + 1) + '/' + st.terrain.level.trucks
        : 'Mode Bebas';
      $('hud-time').textContent = '⏱ ' + Math.floor(st.elapsed / 60) + ' dtk';
      // Live flex readout: the player watches the bridge bend as the truck crosses.
      // Green = stiff (triangulated), red = sagging badly. This is the star metric.
      const flexEl = $('hud-flex');
      flexEl.textContent = 'Lentur: ' + Math.round(st.maxFlex) + 'px';
      flexEl.style.color = st.maxFlex <= 8 ? '#8fd07a' : st.maxFlex <= 16 ? '#e0a83c' : '#ff6b5e';
      $('hud-stars').textContent = '★'.repeat(st.starsEarned) + '☆'.repeat(3 - st.starsEarned);
      $('flash').textContent = st.flash || '';
      // Toolbar active state.
      const tools = ['beam', 'rope', 'plank', 'anchor', 'eraser', 'crate', 'ball', 'barrel'];
      for (const t of tools) {
        const btn = $('tool-' + t);
        if (btn) btn.classList.toggle('active', st.tool === t);
      }
      $('btn-mute').textContent = st.audio.muted ? '🔇 Suara: Mati' : '🔊 Suara: Hidup';
      $('btn-drive').disabled = st.mode !== 'build';
      $('btn-quake').disabled = !(st.mode === 'build' || st.mode === 'drive');
      // Show the right screen overlay for the mode.
      $('screen-title').style.display = st.mode === 'title' ? 'flex' : 'none';
      $('screen-win').style.display = st.mode === 'win' ? 'flex' : 'none';
      $('screen-lose').style.display = st.mode === 'lose' ? 'flex' : 'none';
      $('toolbar').style.display = (st.mode === 'build' || st.mode === 'drive') ? 'flex' : 'none';
      $('hud').style.display = (st.mode === 'build' || st.mode === 'drive') ? 'flex' : 'none';
    },

    showWin: function (stars, seconds, used, budget, maxFlex) {
      const st = this.state;
      document.getElementById('win-stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
      const flexWord = maxFlex <= 8 ? 'kokoh seperti batu!' : maxFlex <= 16 ? 'cukup kokoh.' : 'melentur parah — lain kali tambah segitiga penopang!';
      document.getElementById('win-detail').textContent =
        'Truk sampai di pos! Waktu ' + seconds + ' detik · memakai ' + used + ' dari ' + budget +
        ' bagian · kelenturan jembatan ' + Math.round(maxFlex) + 'px — ' + flexWord;
      document.getElementById('btn-next').style.display =
        st.levelIndex + 1 < LEVELS.length ? 'inline-block' : 'none';
      this.refresh();
    },

    showLose: function (reason) {
      document.getElementById('lose-reason').textContent = reason;
      this.refresh();
    },

    // Stars reward STRUCTURAL QUALITY (triangulation), not thrift: a bridge
    // that barely sags under the truck earns 3; one that flexes 18-40px (a bare
    // deck) earns 1 however few parts it used. Thrift without stiffness is
    // not mastery — the old parts-count rule rewarded the degenerate deck.
    starsFor: function (seconds, used, budget, maxFlex) {
      if (maxFlex <= 8) return 3;
      if (maxFlex <= 16) return 2;
      return 1;
    },
  };
}
