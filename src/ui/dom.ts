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
