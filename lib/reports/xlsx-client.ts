// Dựng và tải tệp .xlsx ở trình duyệt từ ma trận đã được máy chủ kiểm tra quyền. Cột số/tiền ghi dạng SỐ để Excel tính toán được.
export async function saveReportXlsx(matrix: string[][], numeric: boolean[], name: string) {
  const { default: write } = await import('write-excel-file/browser');
  const data = matrix.map((r, i) => r.map((c, j) => (i === 0 ? { value: c, fontWeight: 'bold' as const } : c === '' ? null : numeric[j] && c.trim() !== '' && !Number.isNaN(Number(c)) ? { value: Number(c), type: Number } : { value: c, type: String })));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const blob = await write(data as any, { columns: matrix[0].map(() => ({ width: 18 })) }).toBlob();
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
