// Fabrique le PDF d'exemple de la démonstration : une page de texte, sans
// bibliothèque. Les vrais CV viennent de l'utilisateur.
export function buildTextPdf(markdown: string) {
  const escape = (text: string) => text.replace(/[\\()]/g, "\\$&");
  let y = 790;
  const commands = markdown.split("\n").map((line) => {
    const level = line.match(/^#+/)?.[0].length ?? 0;
    const size = [11, 20, 14, 12][level];
    y -= level ? size + 8 : 16;
    const text = line.replace(/^#+\s*/, "").replace(/^- /, "   - ");
    return `BT /${level ? "B" : "R"} ${size} Tf 56 ${y} Td (${escape(text)}) Tj ET`;
  });
  const stream = commands.join("\n");
  const font = (name: string) =>
    `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /R 5 0 R /B 6 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    font("Helvetica"),
    font("Helvetica-Bold"),
  ];

  // Le format demande la position de chaque objet. En latin1, un caractère = un octet.
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  const start = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join("")}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return Uint8Array.from(pdf, (character) => character.charCodeAt(0));
}
