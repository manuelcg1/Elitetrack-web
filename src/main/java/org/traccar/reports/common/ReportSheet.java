package org.traccar.reports.common;

import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.util.WorkbookUtil;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.TimeZone;

/** Libro de Excel simple para los reportes programados: una hoja por tabla, encabezados en negrita. */
public class ReportSheet {

    private static final int MAX_WIDTH = 60 * 256;

    private final List<Table> tables = new ArrayList<>();
    private final SimpleDateFormat dateFormat;

    public ReportSheet(TimeZone timeZone) {
        dateFormat = new SimpleDateFormat("dd/MM/yyyy HH:mm:ss");
        dateFormat.setTimeZone(timeZone);
    }

    public record Table(String name, List<String> headers, List<List<Object>> rows) {
    }

    public List<List<Object>> table(String name, String... headers) {
        List<List<Object>> rows = new ArrayList<>();
        tables.add(new Table(name, List.of(headers), rows));
        return rows;
    }

    public int size() {
        return tables.stream().mapToInt(table -> table.rows().size()).sum();
    }

    public byte[] toBytes() throws IOException {
        try (Workbook workbook = new XSSFWorkbook(); var stream = new ByteArrayOutputStream()) {
            Font bold = workbook.createFont();
            bold.setBold(true);
            CellStyle headerStyle = workbook.createCellStyle();
            headerStyle.setFont(bold);
            CellStyle decimalStyle = workbook.createCellStyle();
            decimalStyle.setDataFormat(workbook.createDataFormat().getFormat("0.00"));

            for (Table table : tables) {
                Sheet sheet = workbook.createSheet(WorkbookUtil.createSafeSheetName(table.name()));
                Row header = sheet.createRow(0);
                for (int i = 0; i < table.headers().size(); i++) {
                    Cell cell = header.createCell(i);
                    cell.setCellValue(table.headers().get(i));
                    cell.setCellStyle(headerStyle);
                }
                int rowIndex = 1;
                for (List<Object> values : table.rows()) {
                    Row row = sheet.createRow(rowIndex++);
                    for (int i = 0; i < values.size(); i++) {
                        Object value = values.get(i);
                        Cell cell = row.createCell(i);
                        if (value instanceof Double number) {
                            cell.setCellValue(number);
                            cell.setCellStyle(decimalStyle);
                        } else if (value instanceof Number number) {
                            cell.setCellValue(number.doubleValue());
                        } else if (value instanceof Date date) {
                            cell.setCellValue(dateFormat.format(date));
                        } else if (value != null) {
                            cell.setCellValue(value.toString());
                        }
                    }
                }
                sheet.createFreezePane(0, 1);
                // Ancho por cantidad de caracteres: autoSizeColumn necesita fuentes del sistema.
                for (int i = 0; i < table.headers().size(); i++) {
                    int length = table.headers().get(i).length();
                    for (List<Object> values : table.rows()) {
                        Object value = i < values.size() ? values.get(i) : null;
                        if (value instanceof Date) {
                            length = Math.max(length, 19);
                        } else if (value != null) {
                            length = Math.max(length, value.toString().length());
                        }
                    }
                    sheet.setColumnWidth(i, Math.min((length + 3) * 256, MAX_WIDTH));
                }
            }
            workbook.write(stream);
            return stream.toByteArray();
        }
    }

}
