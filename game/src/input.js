// Input for HOOF RUSH v4: keyboard + touch, focus-safe.
// Listeners on window + document + canvas (v3.1 lesson: keyboard did not reach
// the game in the user's iframe preview). Canvas is focusable and focused on
// START RACE and on click. Held keys are cleared on blur/visibility change.
// Fresh implementation.
'use strict';
window.HOOF_INPUT = (function () {
  const held = { gas: false, sprint: false };
  let jumpQueued = false;
  let abilityQueued = false;
  let seenInput = false;
  let onPause = null, onRestart = null, onMute = null;
  let canvasEl = null;

  const KEYMAP = {
    KeyW: 'gas', ArrowUp: 'gas',
    ShiftLeft: 'sprint', ShiftRight: 'sprint',
  };

  function markSeen() { seenInput = true; }

  function keyDown(e) {
    const code = e.code;
    if (code === 'Space' || code === 'ArrowUp' || code === 'ArrowDown' ||
        code === 'ArrowLeft' || code === 'ArrowRight') e.preventDefault();
    if (e.repeat) return;
    markSeen();
    if (KEYMAP[code]) {
      held[KEYMAP[code]] = true;
      return;
    }
    if (code === 'Space') jumpQueued = true;
    else if (code === 'KeyE') abilityQueued = true;
    else if (code === 'KeyP' || code === 'Escape') { if (onPause) onPause(); }
    else if (code === 'KeyR') { if (onRestart) onRestart(); }
    else if (code === 'KeyM') { if (onMute) onMute(); }
  }

  function keyUp(e) {
    const code = e.code;
    if (KEYMAP[code]) held[KEYMAP[code]] = false;
  }

  function clearHeld() { held.gas = false; held.sprint = false; }

  function bind(canvas) {
    canvasEl = canvas;
    canvas.tabIndex = 0;
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    document.addEventListener('keydown', keyDown);
    document.addEventListener('keyup', keyUp);
    canvas.addEventListener('keydown', keyDown);
    canvas.addEventListener('keyup', keyUp);
    canvas.addEventListener('pointerdown', () => { canvas.focus(); markSeen(); });
    window.addEventListener('blur', clearHeld);
    document.addEventListener('visibilitychange', () => { if (document.hidden) clearHeld(); });
  }

  function focusGame() { if (canvasEl) canvasEl.focus(); }

  // Touch buttons: elements with data-act="gas|jump|sprint|ability".
  // gas/sprint are hold-based; jump/ability fire on press.
  function bindTouch(root) {
    root.querySelectorAll('[data-act]').forEach((el) => {
      const act = el.getAttribute('data-act');
      const down = (e) => {
        e.preventDefault();
        markSeen();
        if (act === 'gas') held.gas = true;
        else if (act === 'sprint') held.sprint = true;
        else if (act === 'jump') jumpQueued = true;
        else if (act === 'ability') abilityQueued = true;
        el.classList.add('active');
      };
      const up = (e) => {
        e.preventDefault();
        if (act === 'gas') held.gas = false;
        else if (act === 'sprint') held.sprint = false;
        el.classList.remove('active');
      };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }

  function poll() {
    const ctl = {
      gas: held.gas, sprint: held.sprint,
      jump: jumpQueued, ability: abilityQueued,
    };
    jumpQueued = false;
    abilityQueued = false;
    return ctl;
  }

  function resetSeen() { seenInput = false; }

  return {
    bind, bindTouch, focusGame, poll, clearHeld, resetSeen,
    get seenInput() { return seenInput; },
    get held() { return held; },
    set onPause(f) { onPause = f; },
    set onRestart(f) { onRestart = f; },
    set onMute(f) { onMute = f; },
  };
})();
