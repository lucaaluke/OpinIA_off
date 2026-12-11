// Il vertice del tessuto: un solo triangolo che copre la tela (aPunto in coordinate di clip).
export const VERTICE = `
attribute vec2 aPunto;
void main() { gl_Position = vec4(aPunto, 0.0, 1.0); }`;
