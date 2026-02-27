package main

import (
	"log"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/lonng/nano"
	"github.com/lonng/nano/component"
	"github.com/lonng/nano/scheduler"
	"github.com/lonng/nano/serialize/json"
	"github.com/lonng/nano/session"
)

type (
	// Player represents a game player
	Player struct {
		ID       int64   `json:"id"`
		X        float64 `json:"x"`
		Y        float64 `json:"y"`
		VX       float64 `json:"vx"`
		VY       float64 `json:"vy"`
		FlipX    bool    `json:"flipX"`
		HP       int     `json:"hp"`
		Anim     string  `json:"anim"`
		Skin     string  `json:"skin"`
		Finished bool    `json:"finished"`
	}

	// Room represents the game room
	Room struct {
		component.Base
		group   *nano.Group
		players map[int64]*Player
		mu      sync.RWMutex
		state   string // "waiting", "playing", "finished"
		score   int
	}

	// Messages
	JoinResponse struct {
		Code    int       `json:"code"`
		Result  string    `json:"result"`
		Player  *Player   `json:"player"`
		Players []*Player `json:"players"` // Send existing players
	}

	PlayerUpdate struct {
		ID    int64   `json:"id"`
		X     float64 `json:"x"`
		Y     float64 `json:"y"`
		VX    float64 `json:"vx"`
		VY    float64 `json:"vy"`
		FlipX bool    `json:"flipX"`
		Anim  string  `json:"anim"`
	}

	GameResult struct {
		Win bool `json:"win"`
	}

	ScoreUpdate struct {
		Score int `json:"score"`
	}
)

func NewRoom() *Room {
	return &Room{
		group:   nano.NewGroup("room"),
		players: make(map[int64]*Player),
		state:   "waiting",
	}
}

func (r *Room) AfterInit() {
	session.Lifetime.OnClosed(func(s *session.Session) {
		r.mu.Lock()
		delete(r.players, s.ID())
		r.mu.Unlock()
		r.group.Leave(s)
		r.group.Broadcast("onPlayerLeave", &Player{ID: s.ID()})

		// If player leaves during game, maybe reset or end game?
		if r.state == "playing" && len(r.players) < 2 {
			r.state = "waiting"
			// Notify remaining player?
		}
	})
}

// Join room
func (r *Room) Join(s *session.Session, msg []byte) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	// Log current players
	log.Printf("Player joining. Current players: %d", len(r.players))

	if len(r.players) >= 2 {
		return s.Response(&JoinResponse{Code: 1, Result: "Room full"})
	}

	if r.state == "playing" {
		return s.Response(&JoinResponse{Code: 2, Result: "Game in progress"})
	}

	s.Bind(s.ID())

	// Spawn points based on player count
	spawnX := 100.0
	skin := "player1"
	if len(r.players) > 0 {
		spawnX = 150.0
		skin = "player2"
	}

	p := &Player{
		ID:    s.ID(),
		X:     spawnX,
		Y:     300,
		HP:    100,
		FlipX: false,
		Skin:  skin,
	}
	r.players[s.ID()] = p
	r.group.Add(s)

	// Collect existing players
	var existingPlayers []*Player
	for _, player := range r.players {
		if player.ID != s.ID() {
			existingPlayers = append(existingPlayers, player)
		}
	}

	// Notify others
	r.group.Broadcast("onPlayerJoin", p)

	// Start game if 2 players
	if len(r.players) == 2 {
		r.state = "playing"
		r.score = 0
		scheduler.NewTimer(1*time.Second, func() {
			r.group.Broadcast("onGameStart", nil)
		})
	}

	return s.Response(&JoinResponse{Code: 0, Result: "success", Player: p, Players: existingPlayers})
}

// Update player state
func (r *Room) Update(s *session.Session, msg *PlayerUpdate) error {
	msg.ID = s.ID()

	r.mu.Lock()
	if p, ok := r.players[s.ID()]; ok {
		p.X = msg.X
		p.Y = msg.Y
		p.VX = msg.VX
		p.VY = msg.VY
		p.FlipX = msg.FlipX
		p.Anim = msg.Anim
	}
	r.mu.Unlock()

	return r.group.Broadcast("onPlayerUpdate", msg)
}

// Finish level
func (r *Room) Finish(s *session.Session, msg []byte) error {
	r.mu.Lock()
	defer r.mu.Unlock()

	if p, ok := r.players[s.ID()]; ok {
		p.Finished = true
	}

	// Check if all finished
	allFinished := true
	for _, p := range r.players {
		if !p.Finished {
			allFinished = false
			break
		}
	}

	if allFinished {
		r.state = "finished"
		r.group.Broadcast("onGameOver", &GameResult{Win: true})

		// Reset for replay
		scheduler.NewTimer(5*time.Second, func() {
			r.mu.Lock()
			r.state = "waiting"
			for _, p := range r.players {
				p.Finished = false
				p.X = 100 // Reset pos
				p.Y = 300
			}
			r.mu.Unlock()
			// Could broadcast restart here
		})
	}

	return nil
}

func main() {
	components := &component.Components{}
	components.Register(
		NewRoom(),
		component.WithName("room"),
		component.WithNameFunc(strings.ToLower),
	)

	log.SetFlags(log.LstdFlags | log.Llongfile)

	// serve static files and assets
	http.Handle("/web/", http.StripPrefix("/web/", http.FileServer(http.Dir("web"))))
	http.Handle("/assets/", http.StripPrefix("/assets/", http.FileServer(http.Dir("assets"))))

	log.Println("Nano game server starting on :3250")
	log.Println("Open http://localhost:3250/web/ in your browser to test")

	nano.Listen(":3250",
		nano.WithIsWebsocket(true),
		nano.WithCheckOriginFunc(func(_ *http.Request) bool { return true }),
		nano.WithWSPath("/nano"),
		nano.WithDebugMode(),
		nano.WithSerializer(json.NewSerializer()),
		nano.WithComponents(components),
	)
}
