import React, { useEffect, useRef } from 'react';

export default function ContextMenu({ menu, onClose }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!menu) return;
    function handleClose() {
      onClose();
    }
    function handleKey(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('mousedown', handleClose);
    window.addEventListener('scroll', handleClose, true);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleClose);
      window.removeEventListener('scroll', handleClose, true);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menu, onClose]);

  if (!menu || !menu.items || menu.items.length === 0) return null;

  const menuWidth = 212;
  const approxHeight = menu.items.length * 32 + 12;
  const x = Math.min(menu.x, window.innerWidth - menuWidth - 8);
  const y = Math.min(menu.y, window.innerHeight - approxHeight - 8);

  return (
    <div
      ref={ref}
      className="ctx-menu"
      style={{ left: Math.max(8, x), top: Math.max(8, y) }}
      onMouseDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {menu.items.map((item, idx) => {
        if (item.type === 'separator') {
          return <div key={`sep-${idx}`} className="ctx-sep" />;
        }
        const Icon = item.icon;
        return (
          <button
            key={item.label + idx}
            type="button"
            className={`ctx-item ${item.danger ? 'danger' : ''}`}
            onClick={() => {
              onClose();
              item.onClick && item.onClick();
            }}
          >
            {Icon && <Icon size={14} />}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
