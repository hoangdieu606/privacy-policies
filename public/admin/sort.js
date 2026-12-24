// Reuse the same focusable handle for keyboard, mouse and touch.
export function enableSorting(list, canMove, onChange) {
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  let drag = null;
  let frame = 0;

  function refresh() {
    const rows = [...list.children];
    rows.forEach((row, i) => {
      const grip = row.querySelector('.grip');
      grip.setAttribute(
        'aria-label',
        'Di chuyển ' +
          row.querySelector('h2').textContent +
          ', vị trí ' +
          (i + 1) +
          ' trên ' +
          rows.length,
      );
      grip.disabled = rows.length < 2;
      row.querySelector('[data-action="up"]').disabled = i === 0;
      row.querySelector('[data-action="down"]').disabled = i === rows.length - 1;
    });
  }

  function move(row, to, keyboard = false, start = null) {
    const rows = [...list.children];
    const from = rows.indexOf(row);
    if (!rows[to] || !canMove()) return;
    if (motion.matches && !start) start = rows.map((node) => node.getBoundingClientRect().top + scrollY);
    if (from !== to) {
      const anchor = rows[to + (to > from ? 1 : 0)] ?? null;
      list.insertBefore(row, anchor);
      refresh();
      const grip = row.querySelector('.grip');
      grip.focus({ preventScroll: true });
      if (keyboard) grip.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
    if (start) {
      const change = rows.map((node, i) => {
        node.getAnimations().forEach((animation) => animation.cancel());
        return start[i] - (node.getBoundingClientRect().top + scrollY);
      });
      rows.forEach((node, i) => {
        if (change[i])
          node.animate(
            [{ transform: 'translateY(' + change[i] + 'px)' }, { transform: 'translateY(0)' }],
            { duration: 165, easing: 'ease-out' },
          );
      });
    }
    if (from !== to) onChange(keyboard);
  }

  function step(row, amount, keyboard = false) {
    if (drag || !canMove()) return;
    move(row, [...list.children].indexOf(row) + amount, keyboard);
  }

  list.addEventListener('click', (event) => {
    const row = event.target.closest('.row');
    if (!row) return;
    const action = event.target.closest('button')?.dataset.action;
    if (action === 'up' || action === 'down') step(row, action === 'up' ? -1 : 1);
    else if (!event.target.closest('a, button'))
      row.querySelector('.grip').focus({ preventScroll: true });
  });
  list.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'Escape') return cancel();
    const row = event.target.closest('.row');
    if (!row || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    step(row, event.key === 'ArrowUp' ? -1 : 1, true);
  });

  // Cache row positions once per gesture. Only change transforms while dragging,
  // and swap the actual DOM order once on release.
  function paint(scroll) {
    const { row, rows, bounds, from, y, offset } = drag;
    const height = bounds[from].height;
    const edge = Math.min(72, innerHeight / 5);
    const speed = Math.max(0, y - innerHeight + edge) - Math.max(0, edge - y);
    if (scroll && speed) {
      const previous = scrollY;
      window.scrollBy(0, Math.sign(speed) * Math.min(16, Math.ceil(Math.abs(speed) / 4)));
      if (previous !== scrollY) schedule();
    }
    const top = Math.max(bounds[0].top, Math.min(y + scrollY - offset, bounds.at(-1).bottom - height));
    const shift = top - bounds[from].top;
    row.style.transform = 'translateY(' + shift + 'px)';
    const gap = bounds[1].top - bounds[0].bottom;
    let to = from;
    while (to > 0 && top < bounds[to - 1].middle) to--;
    while (to < rows.length - 1 && top + height > bounds[to + 1].middle) to++;
    if (to === drag.to) return;
    drag.to = to;
    rows.forEach((node, i) => {
      if (node === row) return;
      const direction = i >= to && i < from ? 1 : i <= to && i > from ? -1 : 0;
      node.style.transform = direction ? 'translateY(' + direction * (height + gap) + 'px)' : '';
    });
  }

  function schedule() {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (drag) paint(true);
      });
  }

  function finish(commit) {
    if (!drag) return;
    cancelAnimationFrame(frame);
    frame = 0;
    if (commit && drag.active) paint(false);
    const { pointerId, grip, rows, row, to, active } = drag;
    drag = null;
    if (grip.hasPointerCapture(pointerId)) grip.releasePointerCapture(pointerId);
    if (!active) return;
    // Animate from the actual drop point, not the row's original slot.
    const positions = motion.matches
      ? rows.map((node) => node.getBoundingClientRect().top + scrollY)
      : null;
    list.classList.remove('sorting');
    row.classList.remove('dragging');
    rows.forEach((node) => node.style.removeProperty('transform'));
    move(row, commit ? to : rows.indexOf(row), false, positions);
  }
  function cancel() {
    finish(false);
  }

  list.addEventListener('pointerdown', (event) => {
    const grip = event.target.closest('.grip');
    if (!grip || !event.isPrimary || event.button !== 0 || drag || !canMove() || grip.disabled) return;
    const row = grip.closest('.row');
    const rows = [...list.children];
    const from = rows.indexOf(row);
    grip.focus({ preventScroll: true });
    grip.setPointerCapture(event.pointerId);
    const bounds = rows.map((node) => {
      node.getAnimations().forEach((animation) => animation.finish());
      const { top, bottom, height } = node.getBoundingClientRect();
      return {
        top: top + scrollY,
        bottom: bottom + scrollY,
        height,
        middle: top + scrollY + height / 2,
      };
    });
    const y = event.clientY;
    drag = {
      grip,
      row,
      rows,
      bounds,
      from,
      to: from,
      pointerId: event.pointerId,
      y,
      start: y,
      offset: y + scrollY - bounds[from].top,
      active: false,
    };
  });
  list.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.pointerId) return;
    drag.y = event.clientY;
    if (!drag.active) {
      if (Math.abs(drag.y - drag.start) < 5) return;
      list.classList.add('sorting');
      drag.row.classList.add('dragging');
      drag.active = true;
    }
    schedule();
  });
  list.addEventListener('pointerup', (event) => {
    if (event.pointerId !== drag?.pointerId) return;
    drag.y = event.clientY;
    finish(true);
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    list.addEventListener(type, (event) => {
      if (event.pointerId === drag?.pointerId) cancel();
    });
  }
  window.addEventListener('blur', cancel);
  return { refresh, cancel };
}
