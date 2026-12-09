import { currentLocaleTag } from "@/shared/lib/money";
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import html2canvas from 'html2canvas';

interface ExportData {
  title: string;
  subtitle: string;
  metrics: Array<{ label: string; value: string }>;
  paymentBreakdown?: Array<{ method: string; amount: number; count: number }>;
  additionalData?: Array<{ headers: string[]; rows: string[][] }>;
  chartImages?: Array<{ title: string; dataUrl: string }>;
}

type PdfWithAutoTable = jsPDF & { lastAutoTable?: { finalY: number } };

// Capture a chart element as an image
export async function captureChartAsImage(elementId: string): Promise<string | null> {
  const element = document.getElementById(elementId);
  if (!element) return null;
  
  try {
    const canvas = await html2canvas(element, {
      backgroundColor: '#0f0f12',
      scale: 2,
      logging: false,
      useCORS: true,
    });
    return canvas.toDataURL('image/png');
  } catch (error) {
    console.error('Error capturing chart:', error);
    return null;
  }
}

export function exportToCSV(data: ExportData, filename: string) {
  let csvContent = '';
  
  // Title and subtitle
  csvContent += `${data.title}\n`;
  csvContent += `${data.subtitle}\n\n`;
  
  // Metrics
  csvContent += 'Metrics\n';
  csvContent += 'Label,Value\n';
  data.metrics.forEach(metric => {
    csvContent += `"${metric.label}","${metric.value}"\n`;
  });
  csvContent += '\n';
  
  // Payment Breakdown
  if (data.paymentBreakdown && data.paymentBreakdown.length > 0) {
    csvContent += 'Payment Breakdown\n';
    csvContent += 'Method,Amount,Transactions\n';
    data.paymentBreakdown.forEach(payment => {
      csvContent += `"${payment.method}","$${payment.amount.toLocaleString(currentLocaleTag())}","${payment.count}"\n`;
    });
    csvContent += '\n';
  }
  
  // Additional data sections
  if (data.additionalData) {
    data.additionalData.forEach(section => {
      csvContent += section.headers.join(',') + '\n';
      section.rows.forEach(row => {
        csvContent += row.map(cell => `"${cell}"`).join(',') + '\n';
      });
      csvContent += '\n';
    });
  }
  
  // Create and download file
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportToPDF(data: ExportData, filename: string): Blob {
  try {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;
  
  // Dark theme colors
  const darkBg: [number, number, number] = [15, 15, 18]; // Near black
  const cardBg: [number, number, number] = [25, 25, 30]; // Slightly lighter
  const accentColor: [number, number, number] = [190, 255, 0]; // Lime green accent
  const textWhite: [number, number, number] = [250, 250, 250];
  const textMuted: [number, number, number] = [156, 163, 175];
  const borderColor: [number, number, number] = [45, 45, 55];

  // Fill background
  const fillBackground = () => {
    doc.setFillColor(...darkBg);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
  };

  fillBackground();

  // Header section with accent line
  doc.setFillColor(...accentColor);
  doc.rect(0, 0, pageWidth, 4, 'F');
  
  // Logo/Brand area
  doc.setFillColor(...cardBg);
  doc.roundedRect(14, 15, pageWidth - 28, 35, 3, 3, 'F');
  
  // Title with accent
  doc.setFontSize(24);
  doc.setTextColor(...accentColor);
  doc.text('Rekordo', 22, 32);
  doc.setTextColor(...textWhite);
  doc.text(' Detail', 22 + doc.getTextWidth('Rekordo'), 32);
  
  // Report type
  doc.setFontSize(16);
  doc.setTextColor(...textWhite);
  doc.text(data.title, 22, 44);
  
  // Date/Period
  doc.setFontSize(11);
  doc.setTextColor(...textMuted);
  doc.text(data.subtitle, pageWidth - 22, 32, { align: 'right' });
  
  let yPos = 65;

  // Key Metrics Section
  doc.setFillColor(...cardBg);
  doc.roundedRect(14, yPos - 5, pageWidth - 28, 10 + (Math.ceil(data.metrics.length / 2) * 25), 3, 3, 'F');
  
  doc.setFontSize(12);
  doc.setTextColor(...accentColor);
  doc.text('KEY METRICS', 22, yPos + 5);
  yPos += 15;

  // Metrics in 2 columns
  const metricsPerRow = 2;
  const metricWidth = (pageWidth - 50) / metricsPerRow;
  
  data.metrics.forEach((metric, index) => {
    const col = index % metricsPerRow;
    const row = Math.floor(index / metricsPerRow);
    const xPos = 22 + (col * metricWidth);
    const metricY = yPos + (row * 25);
    
    // Metric value (large, accent for money values)
    doc.setFontSize(18);
    if (metric.value.includes('$')) {
      doc.setTextColor(...accentColor);
    } else {
      doc.setTextColor(...textWhite);
    }
    doc.text(metric.value, xPos, metricY);
    
    // Metric label
    doc.setFontSize(9);
    doc.setTextColor(...textMuted);
    doc.text(metric.label, xPos, metricY + 6);
  });
  
  yPos += (Math.ceil(data.metrics.length / 2) * 25) + 15;

  // Payment Breakdown Section
  if (data.paymentBreakdown && data.paymentBreakdown.length > 0) {
    doc.setFillColor(...cardBg);
    doc.roundedRect(14, yPos - 5, pageWidth - 28, 15 + (data.paymentBreakdown.length * 12), 3, 3, 'F');
    
    doc.setFontSize(12);
    doc.setTextColor(...accentColor);
    doc.text('PAYMENT BREAKDOWN', 22, yPos + 5);
    yPos += 18;
    
    // Payment breakdown table styled
    autoTable(doc, {
      startY: yPos,
      head: [['Payment Method', 'Amount', 'Transactions']],
      body: data.paymentBreakdown.map(p => [
        p.method,
        `$${p.amount.toLocaleString(currentLocaleTag())}`,
        p.count.toString()
      ]),
      theme: 'plain',
      styles: {
        fillColor: cardBg,
        textColor: textWhite,
        fontSize: 10,
        cellPadding: 4,
      },
      headStyles: {
        fillColor: borderColor,
        textColor: accentColor,
        fontStyle: 'bold',
        fontSize: 9,
      },
      alternateRowStyles: {
        fillColor: [30, 30, 38],
      },
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { cellWidth: 45, halign: 'right' },
        2: { cellWidth: 45, halign: 'right' },
      },
      margin: { left: 22, right: 22 },
      tableWidth: 'auto',
    });
    
    yPos = ((doc as PdfWithAutoTable).lastAutoTable?.finalY ?? yPos) + 15;
  }

  // Additional data sections
  if (data.additionalData) {
    data.additionalData.forEach(section => {
      // Check if we need a new page
      if (yPos > 230) {
        doc.addPage();
        fillBackground();
        doc.setFillColor(...accentColor);
        doc.rect(0, 0, pageWidth, 4, 'F');
        yPos = 20;
      }
      
      doc.setFillColor(...cardBg);
      doc.roundedRect(14, yPos - 5, pageWidth - 28, 15 + (section.rows.length * 12), 3, 3, 'F');
      
      doc.setFontSize(12);
      doc.setTextColor(...accentColor);
      doc.text('ADDITIONAL DATA', 22, yPos + 5);
      yPos += 15;
      
      autoTable(doc, {
        startY: yPos,
        head: [section.headers.map((h) => String(h ?? ''))],
        body: section.rows.map((r) => r.map((c) => (c === null || c === undefined ? '' : String(c)))),
        theme: 'plain',
        styles: {
          fillColor: cardBg,
          textColor: textWhite,
          fontSize: 10,
          cellPadding: 4,
        },
        headStyles: {
          fillColor: borderColor,
          textColor: accentColor,
          fontStyle: 'bold',
          fontSize: 9,
        },
        alternateRowStyles: {
          fillColor: [30, 30, 38],
        },
        margin: { left: 22, right: 22 },
      });
      
      yPos = ((doc as PdfWithAutoTable).lastAutoTable?.finalY ?? yPos) + 15;
    });
  }

  // Chart Images Section
  if (data.chartImages && data.chartImages.length > 0) {
    for (const chart of data.chartImages) {
      // Check if we need a new page
      if (yPos > 120) {
        doc.addPage();
        fillBackground();
        doc.setFillColor(...accentColor);
        doc.rect(0, 0, pageWidth, 4, 'F');
        yPos = 20;
      }
      
      // Chart title
      doc.setFillColor(...cardBg);
      doc.roundedRect(14, yPos - 5, pageWidth - 28, 95, 3, 3, 'F');
      
      doc.setFontSize(12);
      doc.setTextColor(...accentColor);
      doc.text(chart.title.toUpperCase(), 22, yPos + 5);
      yPos += 12;
      
      // Add chart image
      try {
        doc.addImage(chart.dataUrl, 'PNG', 22, yPos, pageWidth - 44, 75);
      } catch (e) {
        console.error('Error adding chart image:', e);
      }
      
      yPos += 90;
    }
  }

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    
    // Footer accent line
    doc.setFillColor(...accentColor);
    doc.rect(0, pageHeight - 15, pageWidth, 1, 'F');
    
    // Footer text
    doc.setFontSize(8);
    doc.setTextColor(...textMuted);
    doc.text(
      `Generated on ${new Date().toLocaleDateString(currentLocaleTag())} at ${new Date().toLocaleTimeString(currentLocaleTag())}`,
      14,
      pageHeight - 8
    );
    doc.text(
      `Page ${i} of ${pageCount}`,
      pageWidth - 14,
      pageHeight - 8,
      { align: 'right' }
    );
  }
  
  const pdfBlob = doc.output('blob');

  // Save the PDF via a manual anchor click (more reliable than doc.save in PWAs/standalone)
  try {
    const url = URL.createObjectURL(pdfBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filename}.pdf`;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 1000);
  } catch (saveErr) {
    console.error('Anchor download failed, falling back to doc.save:', saveErr);
    doc.save(`${filename}.pdf`);
  }
  return pdfBlob;
  } catch (err) {
    console.error('exportToPDF failed:', err);
    throw err;
  }
}

export function getMethodDisplayName(method: string): string {
  switch (method.toLowerCase()) {
    case 'cash': return 'Cash';
    case 'card':
    case 'credit_card': return 'Card';
    case 'debit_card': return 'Debit Card';
    case 'gift_certificate': return 'Gift Certificate';
    case 'crypto': return 'Crypto';
    default: return method;
  }
}
