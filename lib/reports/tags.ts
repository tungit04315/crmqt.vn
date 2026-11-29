/** Lọc bảng khi click thẻ/biểu đồ. Thẻ là chuỗi: '' = không lọc; 'a+b' = dòng phải có đủ cả a và b. */
export const matchTag = (rowTags: readonly string[], tag: string | undefined | null): boolean => !tag || tag.split('+').every(t => rowTags.includes(t));
