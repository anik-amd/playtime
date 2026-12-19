package main

import (
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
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
	portFlag := flag.Int("port", 0, "override port")
	versionFlag := flag.Bool("version", false, "print version")
	autostartFlag := flag.Bool("autostart", false, "started at sign-in")
	noOpenFlag := flag.Bool("no-open", false, "do not open the dashboard in the browser")
	flag.Parse()

	if *versionFlag {
		fmt.Println(app.Name, app.Version)
		return
	}

	cfgPath, err := app.LocalConfigPath()
	if err != nil {
		log.Fatal(err)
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

	first, err := platform.AcquireSingleInstance(`Local\playtime-single-instance`)
	if err == nil && !first {
		if !*noOpenFlag && !*autostartFlag {
			_ = platform.OpenURL(dashboardURL)
		}
		return
	}

	override := cfg.DataDir
	if *dataFlag != "" {
		override = *dataFlag
	}
	root, err := app.ResolveSyncRoot(override)
	if err != nil {
		log.Fatal(err)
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

	if exe, err := os.Executable(); err == nil {
		if err := platform.SetAutostart(cfg.Autostart, exe); err != nil {
			log.Println("autostart:", err)
		}
	}

	var tray *platform.Tray
	var trayErr error
	tray, trayErr = platform.NewTray("playtime", func() bool { return getCfg().Paused }, func() {
		_ = platform.OpenURL(dashboardURL)
	}, togglePause, func() {
		if tray != nil {
			tray.Close()
		}
		os.Exit(0)
	})
	if trayErr != nil {
		log.Println("tray:", trayErr)
	}
	if tray != nil {
		go tooltipLoop(tray, st, getNow, getCfg, time.Second)
	}

	go trackLoop(st, getCfg, setNow)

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
		Metadata: func() *metadata.Client {
			c := getCfg()
			return metadata.New(c.IGDBClientID, c.IGDBClientSecret)
		},
		Autostart: func(enabled bool) error {
			exe, err := os.Executable()
			if err != nil {
				return err
			}
			return platform.SetAutostart(enabled, exe)
		},
	}
	srv := server.New(opts)
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println(app.Name, app.Version)
	fmt.Println("data:", root)
	fmt.Println("open:", dashboardURL)
	if !*noOpenFlag && !*autostartFlag {
		go func() { _ = platform.OpenURL(dashboardURL) }()
	}
	log.Fatal(http.Serve(ln, srv.Handler()))
}
