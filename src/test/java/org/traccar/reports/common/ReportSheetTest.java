package org.traccar.reports.common;

import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.util.Arrays;
import java.util.Date;
import java.util.TimeZone;

import static org.junit.jupiter.api.Assertions.assertEquals;

public class ReportSheetTest {

    @Test
    public void testWorkbook() throws Exception {
        ReportSheet sheet = new ReportSheet(TimeZone.getTimeZone("America/Lima"));
        var rows = sheet.table("Viajes", "Vehículo", "Inicio", "Distancia (km)");
        rows.add(Arrays.asList("B5G-954", new Date(1765263600000L), 12.5));
        rows.add(Arrays.asList("CTM495", null, 3));
        assertEquals(2, sheet.size());

        try (var workbook = new XSSFWorkbook(new ByteArrayInputStream(sheet.toBytes()))) {
            Sheet result = workbook.getSheet("Viajes");
            assertEquals("Vehículo", result.getRow(0).getCell(0).getStringCellValue());
            assertEquals("B5G-954", result.getRow(1).getCell(0).getStringCellValue());
            // 2025-12-09 07:00 UTC en Lima es 02:00.
            assertEquals("09/12/2025 02:00:00", result.getRow(1).getCell(1).getStringCellValue());
            assertEquals(12.5, result.getRow(1).getCell(2).getNumericCellValue());
            assertEquals(3.0, result.getRow(2).getCell(2).getNumericCellValue());
        }
    }

}
