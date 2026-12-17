// En el portal las credenciales desaparecen al cerrar la pestaña.
const almacen = () => typeof window !== 'undefined' && window.location?.protocol === 'https:' ? sessionStorage : localStorage;
const ACCESS_TOKEN_KEY = 'atlob_auth_token';
const REFRESH_TOKEN_KEY = 'atlob_refresh_token';

export interface SessionTokens {
  accessToken: string;
  refreshToken?: string;
  empresaActivaId?: string;
}

export function obtenerAccessToken() {
  return almacen().getItem(ACCESS_TOKEN_KEY);
}

export function obtenerRefreshToken() {
  return almacen().getItem(REFRESH_TOKEN_KEY);
}

export function guardarSesion(sesion: SessionTokens) {
  if (!sesion || typeof sesion.accessToken !== 'string' || !sesion.accessToken.trim()) {
    throw new Error('Respuesta de sesión inválida.');
  }
  if (sesion.refreshToken !== undefined && (typeof sesion.refreshToken !== 'string' || !sesion.refreshToken.trim())) {
    throw new Error('Respuesta de renovación inválida.');
  }
  almacen().setItem(ACCESS_TOKEN_KEY, sesion.accessToken);
  if (sesion.refreshToken) almacen().setItem(REFRESH_TOKEN_KEY, sesion.refreshToken);
  if (sesion.empresaActivaId !== undefined) {
    if (sesion.empresaActivaId) localStorage.setItem('atlob_empresa_activa_id', sesion.empresaActivaId);
    else localStorage.removeItem('atlob_empresa_activa_id');
  }
  localStorage.removeItem('atlob_jwt_token');
}

export function limpiarSesion() {
  almacen().removeItem(ACCESS_TOKEN_KEY);
  almacen().removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem('atlob_jwt_token');
  localStorage.removeItem('atlob_empresa_activa_id');
  window.dispatchEvent(new Event('atlob_session_expired'));
}
