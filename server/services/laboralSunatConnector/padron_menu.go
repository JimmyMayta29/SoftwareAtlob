package main

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/chromedp/cdproto/fetch"
	"github.com/chromedp/cdproto/network"
	"github.com/chromedp/chromedp"
)

const menuSOLHost = "e-menu.sunat.gob.pe"

func menuDisponible(ctx context.Context) bool {
	ok, err := chromedp.Run(ctx, chromedp.Evaluate[bool](`location.origin === 'https://e-menu.sunat.gob.pe' &&
		Boolean(document.querySelector('#btnSalir, #txtBusca, [id^="nivel4_"]'))`))
	return err == nil && ok
}

// El menú usa el cliente HTTPS de Go. Chromium conserva la sesión y realiza
// por sí mismo el inicio de sesión y los envíos de formularios a SUNAT.
func prepararMenuSOL(ctx context.Context) error {
	tr := http.DefaultTransport.(*http.Transport).Clone()
	tr.Proxy = nil
	tr.MaxConnsPerHost = 6
	context.AfterFunc(ctx, tr.CloseIdleConnections)
	client := &http.Client{Transport: tr, Timeout: 25 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
	if err := chromedp.Listen(ctx, func(event any) {
		if request, ok := event.(*fetch.EventRequestPaused); ok {
			go servirMenuSOL(ctx, client, request)
		}
	}); err != nil {
		return err
	}
	_, err := chromedp.Call(ctx, fetch.Enable, fetch.EnableParams{Patterns: []*fetch.RequestPattern{
		{URLPattern: "https://" + menuSOLHost + "/*"},
	}})
	return err
}

func servirMenuSOL(ctx context.Context, client *http.Client, event *fetch.EventRequestPaused) {
	// El menú de declaraciones carga sus opciones por XHR. Nunca se
	// reenvía el formulario de autenticación ni se reintenta una escritura.
	xhr := event.Request.Method == http.MethodPost && string(event.ResourceType) == "XHR" && strings.HasPrefix(event.Request.URL, "https://e-menu.sunat.gob.pe/cl-ti-itmenu2/")
	if !xhr && event.Request.Method != http.MethodGet && event.Request.Method != http.MethodHead {
		_, _ = chromedp.Call(ctx, fetch.ContinueRequest, fetch.ContinueRequestParams{RequestID: event.RequestID})
		return
	}
	reply, err := leerMenuSOL(ctx, client, event.Request)
	if err == nil {
		reply.RequestID = event.RequestID
		_, err = chromedp.Call(ctx, fetch.FulfillRequest, reply)
	}
	if err != nil {
		_, _ = chromedp.Call(ctx, fetch.FailRequest, fetch.FailRequestParams{RequestID: event.RequestID, ErrorReason: network.ErrorReasonFailed})
	}
}

func leerMenuSOL(ctx context.Context, client *http.Client, request *network.Request) (fetch.FulfillRequestParams, error) {
	var out fetch.FulfillRequestParams
	u, err := url.Parse(request.URL)
	if err != nil || !isOfficialSolLogin(request.URL) || u.Hostname() != menuSOLHost ||
		(request.Method != http.MethodGet && request.Method != http.MethodHead && request.Method != http.MethodPost) {
		return out, ErrSolMenuUnavailable
	}
	var data io.Reader
	if request.Method == http.MethodPost {
		if !strings.HasPrefix(u.Path, "/cl-ti-itmenu2/") {
			return out, ErrSolMenuUnavailable
		}
		var body bytes.Buffer
		for _, part := range request.PostDataEntries {
			if part == nil || part.Bytes == nil || body.Len()+len(part.Bytes) > 65536 {
				return out, ErrSolMenuUnavailable
			}
			body.Write(part.Bytes)
		}
		if request.HasPostData && body.Len() == 0 {
			return out, ErrSolMenuUnavailable
		}
		data = &body
	} else if request.HasPostData {
		return out, ErrSolMenuUnavailable
	}
	req, err := http.NewRequestWithContext(ctx, request.Method, request.URL, data)
	if err != nil {
		return out, ErrSolMenuUnavailable
	}
	for name, raw := range request.Headers {
		switch http.CanonicalHeaderKey(name) {
		case "Accept", "Accept-Language", "Cookie", "Origin", "Referer", "X-Requested-With", "Content-Type":
			if value, ok := raw.(string); ok {
				req.Header.Set(name, value)
			}
		}
	}
	resp, err := client.Do(req)
	if err != nil {
		return out, ErrSolMenuUnavailable
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 && resp.StatusCode < 400 {
		next, err := resp.Location()
		if err != nil || next.User != nil || (next.Port() != "" && next.Port() != "443") || !portalSUNAT(next.String()) {
			return out, errors.New("SUNAT no entregó un destino oficial.")
		}
	}
	const maxSize = 4 << 20
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxSize+1))
	if err != nil || len(body) > maxSize {
		return out, ErrSolMenuUnavailable
	}
	out.ResponseCode = int64(resp.StatusCode)
	out.Body = body
	for name, values := range resp.Header {
		switch name {
		case "Connection", "Keep-Alive", "Transfer-Encoding", "Content-Length":
			continue
		}
		for _, value := range values {
			out.ResponseHeaders = append(out.ResponseHeaders, &fetch.HeaderEntry{Name: name, Value: value})
		}
	}
	return out, nil
}
