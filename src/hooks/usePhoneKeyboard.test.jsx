// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import usePhoneKeyboard from './usePhoneKeyboard';

// jsdom has no visualViewport, so stand one in: a height and the resize event.
const makeViewport = (height) => {
  const target = new EventTarget();
  target.height = height;
  target.resizeTo = (h) => {
    target.height = h;
    target.dispatchEvent(new Event('resize'));
  };
  return target;
};

describe('usePhoneKeyboard', () => {
  let box;
  let container;
  let viewport;

  beforeEach(() => {
    container = document.createElement('div');
    box = document.createElement('textarea');
    container.appendChild(box);
    document.body.appendChild(container);
    viewport = makeViewport(800);
    window.visualViewport = viewport;
  });

  afterEach(() => {
    container.remove();
    delete window.visualViewport;
    window.innerHeight = 768;
  });

  // One ref for the life of the hook, as a component's useRef would be.
  const render = (enabled = true) => {
    const containerRef = { current: container };
    return renderHook(() => usePhoneKeyboard({ enabled, containerRef }));
  };

  it('is up when the box is focused and the keys come up', () => {
    const { result } = render();
    expect(result.current).toBe(false);
    act(() => box.focus());
    expect(result.current).toBe(true);
    act(() => viewport.resizeTo(480));
    expect(result.current).toBe(true);
  });

  it('goes down when the keyboard closes, even though the box keeps focus', () => {
    const { result } = render();
    act(() => box.focus());
    act(() => viewport.resizeTo(480));
    act(() => viewport.resizeTo(800));
    expect(document.activeElement).toBe(box);
    expect(result.current).toBe(false);
    // Tapping the box again brings the keys, and the bar steps aside again.
    act(() => viewport.resizeTo(480));
    expect(result.current).toBe(true);
  });

  it('ignores small resizes before the keys have shown (browser toolbars)', () => {
    const { result } = render();
    act(() => box.focus());
    act(() => viewport.resizeTo(760));
    expect(result.current).toBe(true);
  });

  it('also follows the window, where only the window resizes', () => {
    const { result } = render();
    act(() => box.focus());
    act(() => {
      window.innerHeight = 400;
      window.dispatchEvent(new Event('resize'));
    });
    expect(result.current).toBe(true);
    act(() => {
      window.innerHeight = 768;
      window.dispatchEvent(new Event('resize'));
    });
    expect(result.current).toBe(false);
  });

  it('goes down on blur', () => {
    const { result } = render();
    act(() => box.focus());
    act(() => box.blur());
    expect(result.current).toBe(false);
  });

  it('is never up when disabled', () => {
    const { result } = render(false);
    act(() => box.focus());
    act(() => viewport.resizeTo(480));
    expect(result.current).toBe(false);
  });
});
