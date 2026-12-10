import { createRenderer } from "./render";

const container = document.getElementById("game");
if (container === null) {
  throw new Error("#game が index.html にない");
}

await createRenderer(container);
