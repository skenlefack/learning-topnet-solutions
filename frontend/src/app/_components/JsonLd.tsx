// Structured data for search engines (schema.org), rendered on the server
import { jsonLd } from '@/lib/seo';

export default function JsonLd({ data }: { data: object | object[] }) {
  // eslint-disable-next-line react/no-danger
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />;
}
