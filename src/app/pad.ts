// Paper on the screen, for when there is no pen nearby.
export function drawing(done: (c: HTMLCanvasElement) => void): () => void {
  const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!,
    box = $<HTMLDialogElement>("#pad"),
    c = $<HTMLCanvasElement>("#paper"),
    x = c.getContext("2d")!;
  let lines: [number, number][][] = [],
    now: [number, number][] | null = null;
  const paint = () => {
    x.fillStyle = "#fff";
    x.fillRect(0, 0, c.width, c.height);
    x.strokeStyle = x.fillStyle = "#1d2b7a";
    x.lineWidth = 5;
    x.lineCap = x.lineJoin = "round";
    for (const l of lines) {
      x.beginPath();
      x.moveTo(...l[0]!);
      if (l.length === 1) x.lineTo(l[0]![0] + 0.1, l[0]![1]);
      for (let i = 1; i < l.length; i++) {
        const [a, b] = [l[i - 1]!, l[i]!];
        x.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      }
      x.lineTo(...l.at(-1)!);
      x.stroke();
    }
    for (const id of ["#pad-done", "#pad-undo", "#pad-clear"]) $<HTMLButtonElement>(id).disabled = !lines.length;
  };
  // The paper keeps its shape inside the element, so there may be empty space beside it.
  const at = (e: PointerEvent): [number, number] => {
    const r = c.getBoundingClientRect(),
      s = Math.min(r.width / c.width, r.height / c.height);
    return [(e.clientX - r.left - (r.width - c.width * s) / 2) / s, (e.clientY - r.top - (r.height - c.height * s) / 2) / s];
  };
  c.onpointerdown = (e) => {
    if (now) return;
    c.setPointerCapture(e.pointerId);
    now = [at(e)];
    lines.push(now);
    paint();
  };
  c.onpointermove = (e) => {
    if (!now) return;
    for (const p of e.getCoalescedEvents?.() ?? [e]) now.push(at(p));
    paint();
  };
  c.onpointerup = c.onpointercancel = () => {
    now = null;
  };
  $("#pad-undo").onclick = () => {
    lines.pop();
    paint();
  };
  $("#pad-clear").onclick = () => {
    lines = [];
    paint();
  };
  $("#pad-done").onclick = () => {
    box.close();
    done(c);
  };
  return () => {
    paint();
    box.showModal();
  };
}
