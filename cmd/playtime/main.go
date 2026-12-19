package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"sync"
	"time"

	"playtime/internal/app"
	"playtime/internal/metadata"
	"playtime/internal/platform"
	"playtime/internal/server"
	"playtime/internal/store"
)

func main() {
	dataFlag := flag.String("data", "", "override data folder")
	configFlag := flag.String("config", "", "override config file")
	portFlag := flag.Int("port", 0, "override port")
	versionFlag := flag.Bool("version", false, "print version")
	autostartFlag := flag.Bool("autostart", false, "started at sign-in")
	noOpenFlag := flag.Bool("no-open", false, "do not open the dashboard in the browser")
	flag.Parse()

	if *versionFlag {
		fmt.Println(app.Name, app.Version)
		return
	}

	cfgPath := *configFlag
	if cfgPath == "" {
		p, err := app.LocalConfigPath()
		if err != nil {
			log.Fatal(err)
		}
		cfgPath = p
	}
	cfg, err := app.LoadConfig(cfgPath)
	if err != nil {
		log.Fatal(err)
	}
	if *portFlag > 0 {
		cfg.Port = *portFlag
	}
	addr := fmt.Sprintf("127.0.0.1:%d", cfg.Port)
	dashboardURL := "http://" + addr

	override := cfg.DataDir
	if *dataFlag != "" {
		override = *dataFlag
	}
	root, err := app.ResolveSyncRoot(override)
	if err != nil {
		log.Fatal(err)
	}

	first, err := platform.AcquireSingleInstance(instanceLockName(root))
	if err == nil && !first {
		if !*noOpenFlag && !*autostartFlag {
			_ = platform.OpenURL(dashboardURL)
		}
		return
	}

	if err := app.EnsureSyncLayout(root); err != nil {
		log.Fatal(err)
	}
	deviceID, err := platform.DeviceID()
	if err != nil {
		log.Fatal(err)
	}
	st, err := store.Open(root, deviceID)
	if err != nil {
		log.Fatal(err)
	}

	var cfgMu sync.RWMutex
	getCfg := func() app.Config {
		cfgMu.RLock()
		defer cfgMu.RUnlock()
		return cfg
	}
	setCfg := func(c app.Config) error {
		cfgMu.Lock()
		defer cfgMu.Unlock()
		if err := app.SaveConfig(cfgPath, c); err != nil {
			return err
		}
		cfg = c
		return nil
	}
	togglePause := func() {
		c := getCfg()
		c.Paused = !c.Paused
		_ = setCfg(c)
	}

	var liveMu sync.Mutex
	var live *server.NowPlaying
	setNow := func(n *server.NowPlaying) {
		liveMu.Lock()
		live = n
		liveMu.Unlock()
	}
	getNow := func() *server.NowPlaying {
		liveMu.Lock()
		defer liveMu.Unlock()
		return live
	}

	if cfg.Autostart {
		if exe, err := os.Executable(); err == nil {
			if err := platform.SetAutostart(true, exe); err != nil {
				log.Println("autostart:", err)
			}
		}
	}

	stop := make(chan struct{})
	trackDone := make(chan struct{})
	go trackLoop(st, getCfg, setNow, stop, trackDone)

	var tray *platform.Tray
	var httpSrv *http.Server
	var quitOnce sync.Once
	quitDone := make(chan struct{})
	restartRequested := make(chan struct{})
	var restartOnce sync.Once
	quit := func() {
		quitOnce.Do(func() {
			close(stop)
			<-trackDone
			if tray != nil {
				tray.Close()
			}
			if httpSrv != nil {
				ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
				_ = httpSrv.Shutdown(ctx)
				cancel()
			}
			close(quitDone)
		})
	}
	requestRestart := func() {
		restartOnce.Do(func() { close(restartRequested) })
		quit()
	}
	darkFn := func() bool {
		c := getCfg()
		if c.Theme == app.ThemeDark {
			return true
		}
		if c.Theme == app.ThemeLight {
			return false
		}
		return platform.SystemUsesDarkTheme()
	}

	tray, trayErr := platform.NewTray("playtime", func() bool { return getCfg().Paused }, func() {
		_ = platform.OpenURL(dashboardURL)
	}, togglePause, requestRestart, quit, darkFn)
	if trayErr != nil {
		log.Println("tray:", trayErr)
	}
	if tray != nil {
		go tooltipLoop(tray, st, getNow, getCfg, time.Second, stop)
	}

	meta := &metadataCache{create: metadata.New}

	opts := server.Options{
		Store:     st,
		Config:    getCfg,
		CoversDir: filepath.Join(root, "covers"),
		Live:      getNow,
		Save:      setCfg,
		Launch: func(id string) error {
			g, ok := st.Game(id)
			if !ok || g.ExePath == "" {
				return fmt.Errorf("no executable set")
			}
			return platform.Launch(g.ExePath, g.ExeArgs)
		},
		PickExe: func() (string, error) {
			return platform.PickExecutable("Select game executable")
		},
		PickDir: func() (string, error) {
			return platform.PickFolder("Select data folder")
		},
		Metadata: func() *metadata.Client {
			return meta.get(getCfg().TGDBApiKey)
		},
		Autostart: func(enabled bool) error {
			exe, err := os.Executable()
			if err != nil {
				return err
			}
			return platform.SetAutostart(enabled, exe)
		},
		Quit: quit,
	}
	srv := server.New(opts)
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		log.Fatal(err)
	}
	httpSrv = &http.Server{Handler: srv.Handler()}
	fmt.Println(app.Name, app.Version)
	fmt.Println("data:", root)
	fmt.Println("open:", dashboardURL)
	if !*noOpenFlag && !*autostartFlag {
		go func() { _ = platform.OpenURL(dashboardURL) }()
	}
	go func() {
		if err := httpSrv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()
	<-quitDone
	select {
	case <-restartRequested:
		platform.ReleaseSingleInstance()
		if exe, err := os.Executable(); err == nil {
			cmd := exec.Command(exe, os.Args[1:]...)
			if wd, err := os.Getwd(); err == nil {
				cmd.Dir = wd
			}
			_ = cmd.Start()
		}
	default:
	}
}
