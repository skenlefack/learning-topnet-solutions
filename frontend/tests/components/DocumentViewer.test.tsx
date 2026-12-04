import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import DocumentViewer from '@/app/learn/_components/DocumentViewer';

const SQL = "-- Base « Savoir Plus »\nCREATE TABLE apprenant (nom VARCHAR(50));\n<script>alert(1)</script>";

describe('DocumentViewer — text / code files', () => {
  const writeText = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    global.fetch = vi.fn().mockResolvedValue({ ok: true, text: () => Promise.resolve(SQL) }) as any;
    Object.assign(navigator, { clipboard: { writeText } });
  });
  afterEach(() => { vi.restoreAllMocks(); writeText.mockClear(); });

  it('shows a SQL script as plain text, never as HTML', async () => {
    const { container } = render(<DocumentViewer url="/storage/academy-documents/l1/x.sql" mimeType="text/plain" filename="savoir-plus.sql" />);
    await waitFor(() => expect(container.querySelector('pre code')?.textContent).toBe(SQL));
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText('savoir-plus.sql')).toBeInTheDocument();
    expect(screen.getByText('3 lignes')).toBeInTheDocument();
    const link = screen.getByText('Télécharger').closest('a')!;
    expect(link).toHaveAttribute('href', '/storage/academy-documents/l1/x.sql');
    expect(link).toHaveAttribute('download', 'savoir-plus.sql');
  });

  it('copies the script to the clipboard', async () => {
    render(<DocumentViewer url="/f.sql" mimeType="text/plain" filename="f.sql" />);
    await waitFor(() => expect(screen.getByText('Copier').closest('button')).not.toBeDisabled());
    await act(async () => { fireEvent.click(screen.getByText('Copier')); });
    expect(writeText).toHaveBeenCalledWith(SQL);
    expect(screen.getByText('Copié')).toBeInTheDocument();
  });

  it('keeps the download when the preview cannot load', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 404 }) as any;
    render(<DocumentViewer url="/f.sql" mimeType="text/plain" filename="f.sql" />);
    await waitFor(() => expect(screen.getByText(/Aperçu indisponible/)).toBeInTheDocument());
    expect(screen.getByText('Télécharger').closest('a')).toHaveAttribute('href', '/f.sql');
  });
});
