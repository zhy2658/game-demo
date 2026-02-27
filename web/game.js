
var config = {
    type: Phaser.AUTO,
    width: 800,
    height: 600,
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { y: 600 },
            debug: false
        }
    },
    scene: {
        preload: preload,
        create: create,
        update: update
    }
};

var game = new Phaser.Game(config);
var player;
var otherPlayers = {};
var platforms;
var cursors;
var lastX = 0;
var lastY = 0;
var lastAnim = '';
var lastFlipX = false;
var myId = 0;
var isConnected = false;
var enemies;
var score = 0;
var scoreText;
var gameOver = false;

function preload ()
{
    // Load assets from the server (using game2 assets)
    // Player 1
    this.load.spritesheet('player1', '/assets/PNG/Players/Tilemap/tilemap_packed.png', { frameWidth: 24, frameHeight: 24 });
    // Player 2 - using a different color/sprite if available, or tinting later. 
    // For now, let's assume we use the same spritesheet but will tint or use different frames if we had them.
    // Actually, let's look for another character in the assets.
    // The provided file list shows /assets/PNG/Players/Tilemap/tilemap_packed.png 
    // Usually these packs have multiple characters.
    
    this.load.spritesheet('tiles', '/assets/PNG/Tiles/Tilemap/tilemap_packed.png', { frameWidth: 18, frameHeight: 18 });
    this.load.spritesheet('enemy', '/assets/PNG/Enemies/Tilemap/tilemap_packed.png', { frameWidth: 24, frameHeight: 24 });
    
    // Correct paths for single tiles (nested Tiles folder)
    this.load.image('spike', '/assets/PNG/Tiles/Tiles/tile_0068.png'); 
    this.load.image('coin', '/assets/PNG/Tiles/Tiles/tile_0151.png'); 
    
    // Sounds
    this.load.audio('jump', '/assets/Sounds/jump-a.ogg');
    this.load.audio('coin', '/assets/Sounds/coin-a.ogg');
    this.load.audio('hit', '/assets/Sounds/hit-a.ogg'); 
}

function create ()
{
    var self = this;
    
    // World
    platforms = this.physics.add.staticGroup();
    createLevel(this); // Creates platforms and goal

    // Players
    // We will create our player when we join the room
    
    // Enemies
    enemies = this.physics.add.group();
    
    // Input
    cursors = this.input.keyboard.createCursorKeys();

    // UI
    scoreText = this.add.text(16, 16, 'score: 0', { fontSize: '32px', fill: '#fff' });

    // Nano Client
    starx.init({host: window.location.hostname, port: 3250, path: '/nano'}, function () {
        console.log("Nano initialized");
        
        starx.on("onPlayerJoin", function(data) {
            if (data.id !== myId) addOtherPlayer(self, data);
        });
        
        starx.on("onPlayerLeave", function(data) {
            removeOtherPlayer(data.id);
        });
        
        starx.on("onPlayerUpdate", function(data) {
            if (data.id !== myId) updateOtherPlayer(data);
        });
        
        starx.on("onGameStart", function() {
            console.log("Game Started!");
            scoreText.setText("Game Started! Score: " + score);
        });

        starx.on("onScoreUpdate", function(data) {
            score = data.score;
            scoreText.setText('Score: ' + score);
        });
        
        starx.on("onGameOver", function(data) {
            gameOver = true;
            var resultText = data.win ? "You Win!" : "Game Over";
            self.add.text(300, 300, resultText, { fontSize: '64px', fill: '#fff' });
            self.physics.pause();
        });

        // Join Room (Co-op matching)
        starx.request("room.join", {}, function(data) {
            if (data.code === 0) {
                myId = data.player.id;
                createPlayer(self, data.player);
                isConnected = true;
                
                if (data.players) {
                    data.players.forEach(p => addOtherPlayer(self, p));
                }
            } else {
                alert("Join failed: " + data.result);
            }
        });
    });
    
    // Animations for Player 1 (Green/Standard)
    this.anims.create({
        key: 'player1_idle',
        frames: this.anims.generateFrameNumbers('player1', { start: 0, end: 0 }),
        frameRate: 10,
        repeat: -1
    });
    this.anims.create({
        key: 'player1_run',
        frames: this.anims.generateFrameNumbers('player1', { start: 1, end: 2 }), // Adjusted frames based on typical pack
        frameRate: 10,
        repeat: -1
    });

    // Animations for Player 2 (Using different frames from same sheet or tint)
    // Typically these packs have multiple characters. Let's try frames 4-6 for P2 if they exist, or just tint.
    // For safety, we'll reuse same frames but tint in createPlayer
    this.anims.create({
        key: 'player2_idle',
        frames: this.anims.generateFrameNumbers('player1', { start: 0, end: 0 }),
        frameRate: 10,
        repeat: -1
    });
    this.anims.create({
        key: 'player2_run',
        frames: this.anims.generateFrameNumbers('player1', { start: 1, end: 2 }),
        frameRate: 10,
        repeat: -1
    });
}

function createLevel(scene) {
    // Ground
    for (var x = 0; x < 800; x += 18) {
        platforms.create(x, 590, 'tiles', 0).setScale(2).refreshBody(); // Using tile index 0
    }
    
    // Platforms
    platforms.create(600, 400, 'tiles', 1).setScale(2).refreshBody();
    platforms.create(50, 250, 'tiles', 1).setScale(2).refreshBody();
    platforms.create(750, 220, 'tiles', 1).setScale(2).refreshBody();
    
    // Goal/Flag
    // Store goal in scene to access it later in createPlayer
    scene.goal = scene.physics.add.staticSprite(750, 180, 'tiles', 110); // Flag tile
    scene.goal.setScale(2);
    
    // Removed the overlap check here because player doesn't exist yet
}

function createPlayer(scene, data) {
    // Determine sprite based on skin
    var spriteKey = 'player1'; 
    
    player = scene.physics.add.sprite(data.x, data.y, spriteKey);
    player.setBounce(0.1);
    player.setCollideWorldBounds(true);
    player.setScale(1.5);
    
    // Assign skin
    player.skin = data.skin; 
    
    // Tint if Player 2
    if (player.skin === 'player2') {
        player.setTint(0xFF5555); // Red tint
    } else {
        player.setTint(0x55FF55); // Green tint
    }
    
    scene.physics.add.collider(player, platforms);
    
    // Add overlap with goal now that player exists
    if (scene.goal) {
        scene.physics.add.overlap(player, scene.goal, reachGoal, null, scene);
    }
}

function addOtherPlayer(scene, data) {
    if (otherPlayers[data.id]) return;
    
    var spriteKey = 'player1';
    
    var p = scene.physics.add.sprite(data.x, data.y, spriteKey);
    p.setBounce(0.1);
    p.setCollideWorldBounds(true);
    p.body.setAllowGravity(false);
    p.setScale(1.5);
    
    // Assign skin
    p.skin = data.skin;
    
    // Tint based on skin
    if (p.skin === 'player2') {
        p.setTint(0xFF5555); // Red tint
    } else {
        p.setTint(0x55FF55); // Green tint
    }
    
    scene.physics.add.collider(p, platforms);
    otherPlayers[data.id] = p;
}

function removeOtherPlayer(id) {
    if (otherPlayers[id]) {
        otherPlayers[id].destroy();
        delete otherPlayers[id];
    }
}

function updateOtherPlayer(data) {
    var p = otherPlayers[data.id];
    if (p) {
        // Use global game instance to access the active scene
        var currentScene = game.scene.scenes[0];
        
        currentScene.tweens.add({
            targets: p,
            x: data.x,
            y: data.y,
            duration: 50
        });
        p.flipX = data.flipX;
        
        // Use skin-specific animation
        var animPrefix = p.skin || 'player1';
        var animKey = animPrefix + '_' + (data.anim.split('_')[1] || 'idle'); 
        // Fallback if data.anim doesn't have underscore or is simple 'run'/'idle'
        if (data.anim === 'run' || data.anim === 'idle') {
             animKey = animPrefix + '_' + data.anim;
        }
        
        if (p.anims.exists(animKey)) {
             p.anims.play(animKey, true);
        }
    }
}

function update ()
{
    if (!player || !isConnected || gameOver) return;

    var vx = 0;
    var vy = player.body.velocity.y;
    var anim = 'idle';
    var flipX = player.flipX;

    if (cursors.left.isDown)
    {
        vx = -160;
        player.setVelocityX(-160);
        
        // Play skin-specific animation
        player.anims.play(player.skin + '_run', true);
        
        player.flipX = true;
        anim = 'run';
        flipX = true;
    }
    else if (cursors.right.isDown)
    {
        vx = 160;
        player.setVelocityX(160);
        
        player.anims.play(player.skin + '_run', true);
        
        player.flipX = false;
        anim = 'run';
        flipX = false;
    }
    else
    {
        player.setVelocityX(0);
        player.anims.play(player.skin + '_idle', true);
    }

    if (cursors.up.isDown && player.body.touching.down)
    {
        player.setVelocityY(-450);
        vy = -450;
    }
    
    // Sync
    if (Math.abs(player.x - lastX) > 1 || Math.abs(player.y - lastY) > 1 || anim !== lastAnim || flipX !== lastFlipX) {
        starx.notify('room.update', {
            id: myId,
            x: player.x,
            y: player.y,
            vx: vx,
            vy: vy,
            flipX: flipX,
            anim: anim
        });
        
        lastX = player.x;
        lastY = player.y;
        lastAnim = anim;
        lastFlipX = flipX;
    }
    
    // Simple fall check
    if (player.y > 580) {
        // Respawn
        player.y = 0;
        player.x = 100;
    }
}

function reachGoal(player, goal) {
    // Notify server we reached goal
    starx.notify('room.finish', {});
}
