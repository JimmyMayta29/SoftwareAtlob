export const provisional = { Name:'AtlobERP.PruebaLocal', Publisher:'CN=PruebaLocal', PublisherDisplayName:'ATLOB (prueba local)' };

export function validar(datos) {
  const { Name, Publisher, PublisherDisplayName, StoreId } = datos;
  if (![Name, Publisher, PublisherDisplayName, StoreId].every(v => typeof v === 'string' && v === v.trim()) ||
      !/^[a-zA-Z0-9.-]{3,50}$/.test(Name) || Name === provisional.Name ||
      !/^CN=[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(Publisher) ||
      !/^[^\x00-\x1f]{1,256}$/.test(PublisherDisplayName) || !/^9[A-Z0-9]{11}$/.test(StoreId)) {
    throw Error('Se necesita la identidad de ATLOB ERP asignada en Partner Center. Revisa Name, Publisher, PublisherDisplayName y StoreId.');
  }
  return datos;
}
