export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent: HTMLElement,
  text?: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  parent.appendChild(el);
  return el;
}

export function button(
  parent: HTMLElement,
  text: string,
  onClick: () => void,
): HTMLButtonElement {
  const el = element("button", "", parent, text);
  el.addEventListener("click", onClick);
  return el;
}

/** プレイヤーの呼び名。スカーフの色で呼ぶ(STYLE_GUIDE.md) */
const NAMES = ["赤", "青", "黄", "緑"];
export const playerName = (id: number): string =>
  NAMES[id % NAMES.length] ?? String(id);
