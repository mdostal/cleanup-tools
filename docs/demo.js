// In-memory sample only. No file or network access.
const samples = [
  ["Trail map.pdf", "_sorted/pdfs"],
  ["Sunrise.jpg", "_sorted/photos"],
  ["Packing list.docx", "_sorted/docs"],
  ["Workshop budget.xlsx", "_sorted/data"],
  ["Coast.mp4", "_sorted/videos"],
];
const byId = id => document.getElementById(id);
const decisions = [];

function render(message) {
  const pending = samples.length - decisions.length;
  const [name, dest] = samples[decisions.length] || ["Review complete", ""];
  byId("file").textContent = name;
  byId("dest").textContent = dest;
  document.querySelector(".path").hidden = !pending;
  byId("progress").textContent = pending + " pending";
  byId("approve").disabled = byId("reject").disabled = !pending;
  byId("undo").disabled = decisions.length === 0;
  byId("feedback").textContent = message + (pending ? " Next file is " + name + "." : " No files moved.");
  document.dispatchEvent(new CustomEvent("queue-state", { detail: { pending } }));
  if (!pending) byId("undo").focus();
}

for (const action of ["approve", "reject"]) {
  byId(action).addEventListener("click", () => {
    const [file] = samples[decisions.length];
    decisions.push(action);
    render((action === "approve" ? "Approved " : "Rejected ") + file + ".");
  });
}
byId("undo").addEventListener("click", () => {
  decisions.pop();
  render("Decision undone.");
  if (!decisions.length) byId("approve").focus();
});

document.addEventListener("keydown", event => {
  if (event.metaKey || event.ctrlKey || event.altKey || /^(input|textarea|select)$/i.test(event.target.tagName)) return;
  const key = event.key.toLowerCase();
  const button = { a: byId("approve"), r: byId("reject"), u: byId("undo") }[key];
  if (button && !button.disabled) button.click();
});

byId("copy").addEventListener("click", async () => {
  const commands = byId("commands");
  try {
    await navigator.clipboard.writeText(commands.textContent);
    byId("copied").textContent = "Commands copied.";
  } catch {
    window.getSelection().selectAllChildren(commands);
    byId("copied").textContent = "Commands selected. Copy the highlighted text.";
  }
});
