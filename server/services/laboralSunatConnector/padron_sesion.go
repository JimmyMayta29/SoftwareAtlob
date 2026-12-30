package main

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"

	"time"

	"github.com/chromedp/chromedp"
)

var (
	// ErrSolCaptchaRequired indica que SUNAT mostró un reto CAPTCHA en el acceso SOL.
	ErrSolCaptchaRequired = errors.New("SUNAT solicitó un CAPTCHA en el acceso SOL; inicie sesión manualmente una vez en el portal SOL para restablecerlo")
	// ErrSolAuthRejected indica que SUNAT rechazó las credenciales SOL.
	ErrSolAuthRejected = errors.New("SUNAT rechazó las credenciales SOL proporcionadas")
	// ErrSolBrowserMissing indica que no se encontró Microsoft Edge ni Google Chrome instalado.
	ErrSolBrowserMissing  = errors.New("no se encontró Microsoft Edge ni Google Chrome en el equipo (puede definir la variable CHROME_PATH)")
	ErrSolMenuUnavailable = errors.New("No se pudo conectar al menú SOL de SUNAT desde el servidor.")
	// ErrSolCooldown indica que el acceso SOL está temporalmente en pausa tras un error previo.
	ErrSolCooldown = errors.New("acceso SOL RHE en pausa temporal por seguridad")
)

func sesionPadron(parentCtx context.Context, ruc, usuarioSOL, claveSOL string, action func(context.Context, string) error) error {
	return sesionLaboral(parentCtx, ruc, usuarioSOL, claveSOL, false, action)
}

const inicioPlame = "https://e-menu.sunat.gob.pe/cl-ti-itmenu2/MenuInternetPlataforma.htm?exe=55.1.1.1.1"

func sesionLaboral(parentCtx context.Context, ruc, usuarioSOL, claveSOL string, plame bool, action func(context.Context, string) error) error {
	execPath := findChromiumExecutable()
	if execPath == "" {
		return ErrSolBrowserMissing
	}

	tmpProfile, err := os.MkdirTemp("", "atlob-sol-*")
	if err != nil {
		return fmt.Errorf("error creando perfil temporal de navegador: %w", err)
	}
	defer os.RemoveAll(tmpProfile)

	opts := append(append([]chromedp.ExecAllocatorOption(nil), chromedp.DefaultExecAllocatorOptions[:]...),
		chromedp.ExecPath(execPath),
		chromedp.UserDataDir(tmpProfile),
		chromedp.DisableGPU,
		chromedp.NoSandbox,
		chromedp.Flag("disable-dev-shm-usage", true),
		chromedp.WindowSize(1280, 900),
	)
	allocCtx, cancelAlloc := chromedp.NewExecAllocator(parentCtx, opts...)
	defer cancelAlloc()

	runCtx, cancelRun := chromedp.NewContext(allocCtx)
	defer cancelRun()

	timeoutCtx := runCtx
	if err := prepararMenuSOL(timeoutCtx); err != nil {
		return err
	}
	loginURL := "https://e-menu.sunat.gob.pe/cl-ti-itmenu/MenuInternet.htm"
	if plame {
		loginURL = inicioPlame
	}
	if err := loginSOL(timeoutCtx, loginURL, ruc, usuarioSOL, claveSOL); err != nil {
		return err
	}
	return action(timeoutCtx, tmpProfile)
}

func loginSOL(timeoutCtx context.Context, loginURL, ruc, usuarioSOL, claveSOL string) error {
	if err := chromedp.Do(timeoutCtx); err != nil {
		return err
	}
	page, cancel := context.WithTimeout(timeoutCtx, 38*time.Second)
	formErr := abrirFormularioSOL(page, loginURL, loginURL == inicioPlame)
	cancel()
	// Reintentar exclusivamente la navegación pública, antes de ingresar credenciales.
	if loginURL != inicioPlame && (errors.Is(formErr, ErrSolMenuUnavailable) || errors.Is(formErr, context.DeadlineExceeded)) {
		fallback, stop := context.WithTimeout(timeoutCtx, 38*time.Second)
		formErr = abrirFormularioSOL(fallback, tramitesYConsultasURL, false)
		stop()
	}
	if formErr != nil {
		return formErr
	}

	if err := chromedp.Do(timeoutCtx,
		chromedp.SetValue(chromedp.ID("txtRuc"), ruc),
		chromedp.SetValue(chromedp.ID("txtUsuario"), usuarioSOL),
		chromedp.SetValue(chromedp.ID("txtContrasena"), claveSOL),
	); err != nil {
		return fmt.Errorf("error completando credenciales SOL: %w", err)
	}

	_, _ = chromedp.Run(timeoutCtx, chromedp.Evaluate[any](`(() => {
		for (const id of ['txtRuc', 'txtUsuario', 'txtContrasena']) {
			const el = document.getElementById(id);
			if (el) {
				el.dispatchEvent(new Event('input', { bubbles: true }));
				el.dispatchEvent(new Event('change', { bubbles: true }));
			}
		}
		return true;
	})()`))

	if !retornoSOLListo(timeoutCtx, loginURL == inicioPlame) {
		return errors.New("SUNAT no mostró un formulario de acceso oficial.")
	}
	if err := chromedp.Do(timeoutCtx, chromedp.Click(chromedp.ID("btnAceptar"))); err != nil {
		return fmt.Errorf("error enviando formulario SOL: %w", err)
	}

	// 2. Esperar llegada a Menú SOL, detección de CAPTCHA o rechazo de credenciales
	loginDeadline := time.Now().Add(28 * time.Second)
	loggedIn := false
	omitioCodigo := false
	for time.Now().Before(loginDeadline) {
		if timeoutCtx.Err() != nil {
			return fmt.Errorf("tiempo de espera agotado durante login SOL: %w", timeoutCtx.Err())
		}

		curURL, _ := chromedp.Run(timeoutCtx, chromedp.Location())
		if strings.HasPrefix(curURL, "chrome-error:") {
			return ErrSolMenuUnavailable
		}
		if !omitioCodigo && esSeleccionMetodoSOL(curURL) {
			ok, _ := chromedp.Run(timeoutCtx, chromedp.Evaluate[bool](`(() => {
				const btn = document.getElementById('btnWithOutCode');
				if (!btn || btn.disabled || btn.offsetParent === null) return false;
				btn.click();
				return true;
			})()`))
			if ok {
				omitioCodigo = true
				time.Sleep(500 * time.Millisecond)
				continue
			}
		}
		captchaVisible, _ := chromedp.Run(timeoutCtx, chromedp.Evaluate[bool](`(() => {
			const el = document.getElementById('txtCaptcha');
			if (!el) return false;
			const s = window.getComputedStyle(el);
			return Boolean(s && s.display !== 'none' && s.visibility !== 'hidden' && el.offsetParent !== null);
		})()`))
		errMsg, _ := chromedp.Run(timeoutCtx, chromedp.Evaluate[string](`(() => {
			for (const sel of ['#spanMensajeError', '#divMensajeError', '#lblMensaje', '.mensajeError']) {
				const el = document.querySelector(sel);
				if (el && el.offsetParent !== null) {
					const t = (el.innerText || el.textContent || '').trim();
					if (t) return t;
				}
			}
			return '';
		})()`))

		if (loginURL != inicioPlame && isSunatMenuURL(curURL) && menuDisponible(timeoutCtx)) || (loginURL == inicioPlame && strings.Split(curURL, "?")[0] == "https://e-menu.sunat.gob.pe/cl-ti-itmenu2/MenuInternetPlataforma.htm") {
			loggedIn = true
			break
		}
		if captchaVisible {
			return ErrSolCaptchaRequired
		}
		if errMsg != "" {
			return fmt.Errorf("%w: %s", ErrSolAuthRejected, errMsg)
		}

		time.Sleep(500 * time.Millisecond)
	}
	if !loggedIn {
		return errors.New("no se alcanzó el Menú SOL tras iniciar sesión (verifique RUC, Usuario SOL, Clave SOL o disponibilidad de SUNAT)")
	}

	return nil
}

func abrirFormularioSOL(page context.Context, entry string, plame bool) error {
	if err := chromedp.Do(page, chromedp.Navigate(entry)); err != nil {
		return solNavigationError(err)
	}
	if err := chromedp.Do(page,
		chromedp.WaitVisible(chromedp.ID("txtRuc")),
		chromedp.WaitVisible(chromedp.ID("txtUsuario")),
		chromedp.WaitVisible(chromedp.ID("txtContrasena")),
		chromedp.WaitVisible(chromedp.ID("btnAceptar")),
	); err != nil {
		return fmt.Errorf("no se pudo cargar el formulario de login SOL de SUNAT: %w", err)
	}
	loginPage, err := chromedp.Run(page, chromedp.Location())
	if err != nil || !isOfficialSolLogin(loginPage) {
		return errors.New("SUNAT no mostró un formulario de acceso oficial.")
	}
	// SUNAT completa originalUrl y state después de habilitar el botón Aceptar.
	for !retornoSOLListo(page, plame) {
		if err := chromedp.Do(page, chromedp.Sleep(160*time.Millisecond)); err != nil {
			return errors.New("SUNAT no mostró un formulario de acceso oficial.")
		}
	}
	return nil
}

func retornoSOLListo(ctx context.Context, plame bool) bool {
	retorno := "https://e-menu.sunat.gob.pe/cl-ti-itmenu/AutenticaMenuInternet.htm"
	if plame {
		retorno = "https://e-menu.sunat.gob.pe/cl-ti-itmenu2/AutenticaMenuInternetPlataforma.htm"
	}
	ready, err := chromedp.Run(ctx, chromedp.Evaluate[bool](`(() => {
		if (location.origin !== 'https://api-seguridad.sunat.gob.pe' || document.readyState !== 'complete') return false;
		const url = new URL(location.href);
		const back = document.getElementById('originalUrl');
		const form = back?.form;
		const button = document.getElementById('btnAceptar');
		if (!form || form.method !== 'post' || !button || button.disabled) return false;
		const target = new URL(form.action);
		const expected = '`+retorno+`';
		if (target.origin !== location.origin || target.username || target.password || !target.pathname.endsWith('/oauth2/j_security_check')) return false;
		if (back.value !== expected || url.searchParams.get('originalUrl') !== expected) return false;
		const state = form.querySelector('input[name=state]')?.value;
		const fromPortal = url.searchParams.get('state');
		return Boolean(state && fromPortal && state.replace(/=+$/, '') === fromPortal.replace(/=+$/, ''));
	})()`))
	return err == nil && ready
}

func solNavigationError(err error) error {
	switch message := err.Error(); {
	case strings.Contains(message, "net::ERR_CONNECTION_RESET"),
		strings.Contains(message, "net::ERR_CONNECTION_REFUSED"),
		strings.Contains(message, "net::ERR_CONNECTION_CLOSED"),
		strings.Contains(message, "net::ERR_CONNECTION_TIMED_OUT"),
		strings.Contains(message, "net::ERR_NAME_NOT_RESOLVED"):
		return ErrSolMenuUnavailable
	default:
		return fmt.Errorf("no se pudo cargar el formulario de login SOL de SUNAT: %w", err)
	}
}

func isOfficialSolLogin(raw string) bool {
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" || u.User != nil || (u.Port() != "" && u.Port() != "443") {
		return false
	}
	return strings.EqualFold(u.Hostname(), "api-seguridad.sunat.gob.pe") ||
		strings.EqualFold(u.Hostname(), "e-menu.sunat.gob.pe")
}

func esSeleccionMetodoSOL(raw string) bool {
	u, err := url.Parse(raw)
	return err == nil && u.Scheme == "https" && u.User == nil && (u.Port() == "" || u.Port() == "443") &&
		strings.EqualFold(u.Hostname(), "api-seguridad.sunat.gob.pe") &&
		strings.Contains(u.Path, "/oauth2/proceso-seguridad")
}

func isSunatMenuURL(raw string) bool {
	u, err := url.Parse(raw)
	return err == nil && isOfficialSolLogin(raw) && u.Hostname() == menuSOLHost &&
		strings.EqualFold(u.Path, "/cl-ti-itmenu/MenuInternet.htm")
}

func findChromiumExecutable() string {
	for _, envKey := range []string{"CHROME_PATH", "EDGE_PATH", "BROWSER_PATH"} {
		if p := strings.TrimSpace(os.Getenv(envKey)); p != "" {
			if _, err := os.Stat(p); err == nil {
				return p
			}
		}
	}

	var candidates []string
	switch runtime.GOOS {
	case "windows":
		pf := os.Getenv("ProgramFiles")
		pf86 := os.Getenv("ProgramFiles(x86)")
		localApp := os.Getenv("LOCALAPPDATA")
		candidates = []string{
			filepath.Join(pf, "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(pf86, "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(localApp, "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
			filepath.Join(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
		}
	case "darwin":
		candidates = []string{
			"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
			"/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
			"/Applications/Chromium.app/Contents/MacOS/Chromium",
		}
	default:
		for _, bin := range []string{"google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge"} {
			if p, err := exec.LookPath(bin); err == nil {
				return p
			}
		}
	}

	for _, c := range candidates {
		if c != "" {
			if _, err := os.Stat(c); err == nil {
				return c
			}
		}
	}
	return ""
}
