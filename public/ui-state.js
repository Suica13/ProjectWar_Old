// Assigning an unchanged reflected attribute can still trigger a DOM mutation.
export function setHidden(node, hidden) {
 const value = Boolean(hidden);
 if (node.hidden !== value) node.hidden = value;
}
export function setDisabled(node, disabled) {
 const value = Boolean(disabled);
 if (node.disabled !== value) node.disabled = value;
}
