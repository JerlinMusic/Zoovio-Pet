export interface PublishedLabResult {
  fileId: string;
  petId: string;
  title: string;
  date: string;
  fileName: string;
  mimeType: 'application/pdf';
}

type GetToken = () => Promise<string | undefined>;

async function request(path: string, getToken: GetToken, signal: AbortSignal) {
  const token = await getToken();
  signal.throwIfAborted();
  if (!token) throw new Error('Inicia sesión nuevamente para consultar resultados de laboratorio.');
  const response = await fetch(path, { headers: { Authorization: `Bearer ${token}` }, signal, cache: 'no-store' });
  if (!response.ok) throw new Error('No se pudo consultar el resultado autorizado. Verifica tu sesión e inténtalo nuevamente.');
  return response;
}

function ownerQuery(petId: string) {
  return new URLSearchParams({ petId, view: 'published_lab_results' }).toString();
}

export async function loadPublishedLabResults(petId: string, getToken: GetToken, signal: AbortSignal): Promise<PublishedLabResult[]> {
  const response = await request(`/api/files/clinical?${ownerQuery(petId)}`, getToken, signal);
  const data = await response.json();
  if (!Array.isArray(data.files)) throw new Error('No se pudo consultar el catálogo de resultados.');
  return data.files.filter((item: PublishedLabResult) => item?.petId === petId && item.mimeType === 'application/pdf' &&
    typeof item.fileId === 'string' && item.fileId && typeof item.fileName === 'string' &&
    typeof item.title === 'string' && typeof item.date === 'string');
}

export async function downloadPublishedLabResult(petId: string, fileId: string, getToken: GetToken, signal: AbortSignal): Promise<Blob> {
  const response = await request(`/api/files/clinical/${encodeURIComponent(fileId)}/download?${ownerQuery(petId)}`, getToken, signal);
  if (response.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/pdf') {
    throw new Error('El resultado no contiene un PDF compatible.');
  }
  const pdf = await response.blob();
  signal.throwIfAborted();
  if (!pdf.size || pdf.size > 10 * 1024 * 1024) throw new Error('El tamaño del PDF no es compatible.');
  return pdf;
}
