import { route, readJson } from '@/lib/server/http';
import { previewTemplatePdf } from '@/lib/server/contract-templates';

/** Xem thử PDF của mẫu đang soạn (id chỉ để khớp đường dẫn; nội dung lấy từ thân yêu cầu). */
export const POST = (req: Request) => route(req, async c => {
  const { bytes, fileName } = await previewTemplatePdf(c, await readJson(req, 200_000));
  return new Response(Buffer.from(bytes), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${fileName}"`, 'Cache-Control': 'private, no-store' } });
});
