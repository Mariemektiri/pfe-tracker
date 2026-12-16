package com.pfetracker.demo;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/** A one-page text PDF, without a library. Same bytes as src/lib/demo-pdf.ts. */
final class DemoPdf {

    private static final int[] SIZE_BY_LEVEL = {11, 20, 14, 12};

    private DemoPdf() {
    }

    static byte[] of(String markdown) {
        int y = 790;
        List<String> commands = new ArrayList<>();
        for (String line : markdown.split("\n", -1)) {
            int level = 0;
            while (level < line.length() && line.charAt(level) == '#') level++;
            int size = SIZE_BY_LEVEL[level];
            y -= level > 0 ? size + 8 : 16;
            String text = line.replaceFirst("^#+\\s*", "").replaceFirst("^- ", "   - ")
                    .replaceAll("[\\\\()]", "\\\\$0");
            commands.add("BT /" + (level > 0 ? "B" : "R") + " " + size + " Tf 56 " + y + " Td (" + text + ") Tj ET");
        }
        String stream = String.join("\n", commands);
        List<String> objects = List.of(
                "<< /Type /Catalog /Pages 2 0 R >>",
                "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
                "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /R 5 0 R /B 6 0 R >> >> >>",
                "<< /Length " + stream.length() + " >>\nstream\n" + stream + "\nendstream",
                font("Helvetica"),
                font("Helvetica-Bold"));

        // The format requires the position of each object. In Latin-1, one character is one byte.
        StringBuilder pdf = new StringBuilder("%PDF-1.4\n");
        StringBuilder offsets = new StringBuilder();
        for (int i = 0; i < objects.size(); i++) {
            offsets.append("%010d 00000 n \n".formatted(pdf.length()));
            pdf.append(i + 1).append(" 0 obj\n").append(objects.get(i)).append("\nendobj\n");
        }
        int start = pdf.length();
        int count = objects.size() + 1;
        pdf.append("xref\n0 ").append(count).append("\n0000000000 65535 f \n").append(offsets);
        pdf.append("trailer\n<< /Size ").append(count).append(" /Root 1 0 R >>\nstartxref\n")
                .append(start).append("\n%%EOF\n");
        return pdf.toString().getBytes(StandardCharsets.ISO_8859_1);
    }

    private static String font(String name) {
        return "<< /Type /Font /Subtype /Type1 /BaseFont /" + name + " /Encoding /WinAnsiEncoding >>";
    }
}
