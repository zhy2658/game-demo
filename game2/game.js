const config = {
    type: Phaser.AUTO,
    width: 800,
    height: 600,
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH
    },
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { y: 800 },
            debug: false
        }
    },
    scene: {
        preload: preload,
        create: create,
        update: update
    }
};

const game = new Phaser.Game(config);

let player;
let enemies;
let platforms;
let cursors;
let bullets;
let score = 0;
let scoreText;
let gameOver = false;
let lastFired = 0;
let sounds = {};
let touchControls = {
    left: false,
    right: false,
    jump: false,
    shoot: false
};

function preload() {
    // 加载玩家图片
    this.load.image('player', 'assets/PNG/Players/Tiles/tile_0000.png');

    // 加载敌人图片
    this.load.image('enemy', 'assets/PNG/Enemies/Tiles/tile_0000.png');

    // 加载地形图片
    this.load.image('ground', 'assets/PNG/Tiles/Tiles/tile_0000.png');
    this.load.image('platform', 'assets/PNG/Tiles/Tiles/tile_0001.png');

    // 加载子弹图片
    this.load.image('bullet', 'assets/PNG/Weapons/Tiles/tile_0000.png');

    // 加载金币图片
    this.load.image('coin', 'assets/PNG/Interface/Tiles/tile_0020.png');

    // 加载音效
    this.load.audio('jump', 'assets/Sounds/jump-a.ogg');
    this.load.audio('shoot', 'assets/Sounds/shoot-a.ogg');
    this.load.audio('coin', 'assets/Sounds/coin-a.ogg');
    this.load.audio('hurt', 'assets/Sounds/hurt-a.ogg');
    this.load.audio('explosion', 'assets/Sounds/explosion-a.ogg');
}

function create() {
    // 添加音效
    sounds.jump = this.sound.add('jump');
    sounds.shoot = this.sound.add('shoot');
    sounds.coin = this.sound.add('coin');
    sounds.hurt = this.sound.add('hurt');
    sounds.explosion = this.sound.add('explosion');

    // 创建平台
    platforms = this.physics.add.staticGroup();

    // 地面
    for (let i = 0; i < 10; i++) {
        platforms.create(i * 80 + 40, 580, 'ground').setScale(2).refreshBody();
    }

    // 平台
    platforms.create(200, 450, 'platform').setScale(1.5).refreshBody();
    platforms.create(600, 400, 'platform').setScale(1.5).refreshBody();
    platforms.create(400, 300, 'platform').setScale(1.5).refreshBody();
    platforms.create(100, 200, 'platform').setScale(1.5).refreshBody();
    platforms.create(700, 250, 'platform').setScale(1.5).refreshBody();

    // 创建玩家
    player = this.physics.add.sprite(100, 450, 'player');
    player.setBounce(0.2);
    player.setCollideWorldBounds(true);
    player.setScale(0.8);
    player.health = 3;

    // 创建敌人组
    enemies = this.physics.add.group();

    // 生成敌人
    spawnEnemy.call(this, 600, 350);
    spawnEnemy.call(this, 400, 250);
    spawnEnemy.call(this, 700, 200);

    // 创建金币组
    this.coins = this.physics.add.group();

    // 生成金币
    this.coins.create(200, 400, 'coin').setScale(0.5);
    this.coins.create(600, 350, 'coin').setScale(0.5);
    this.coins.create(400, 250, 'coin').setScale(0.5);
    this.coins.create(100, 150, 'coin').setScale(0.5);
    this.coins.create(700, 200, 'coin').setScale(0.5);

    // 创建子弹组
    bullets = this.physics.add.group({
        defaultKey: 'bullet',
        maxSize: 20
    });

    // 碰撞检测
    this.physics.add.collider(player, platforms);
    this.physics.add.collider(enemies, platforms);
    this.physics.add.collider(this.coins, platforms);

    // 玩家收集金币
    this.physics.add.overlap(player, this.coins, collectCoin, null, this);

    // 子弹击中敌人
    this.physics.add.overlap(bullets, enemies, hitEnemy, null, this);

    // 玩家碰到敌人
    this.physics.add.overlap(player, enemies, hitPlayer, null, this);

    // 键盘输入
    cursors = this.input.keyboard.createCursorKeys();
    this.spaceKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);

    // 创建触摸控制按钮
    createTouchControls.call(this);

    // 分数文本
    scoreText = this.add.text(16, 16, '分数: 0 | 生命: 3', {
        fontSize: '24px',
        fill: '#fff',
        fontFamily: 'Arial'
    }).setScrollFactor(0).setDepth(100);

    // 游戏结束文本
    this.gameOverText = this.add.text(400, 300, '', {
        fontSize: '48px',
        fill: '#ff0000',
        fontFamily: 'Arial'
    }).setOrigin(0.5);

    // 定时生成敌人
    this.time.addEvent({
        delay: 5000,
        callback: () => {
            if (!gameOver) {
                const x = Phaser.Math.Between(100, 700);
                spawnEnemy.call(this, x, 0);
            }
        },
        loop: true
    });
}

function update(time) {
    if (gameOver) {
        return;
    }

    // 玩家移动（键盘或触摸）
    if (cursors.left.isDown || touchControls.left) {
        player.setVelocityX(-200);
        player.flipX = true;
    } else if (cursors.right.isDown || touchControls.right) {
        player.setVelocityX(200);
        player.flipX = false;
    } else {
        player.setVelocityX(0);
    }

    // 跳跃（键盘或触摸）
    if ((cursors.up.isDown || touchControls.jump) && (player.body.touching.down || player.body.blocked.down)) {
        player.setVelocityY(-400);
        sounds.jump.play();
        touchControls.jump = false;
    }

    // 射击（键盘或触摸）
    if ((this.spaceKey.isDown || touchControls.shoot) && time > lastFired) {
        shoot.call(this);
        lastFired = time + 300;
        touchControls.shoot = false;
    }

    // 敌人移动
    enemies.children.entries.forEach(enemy => {
        if (enemy.body.velocity.x === 0) {
            enemy.body.velocity.x = enemy.direction * 100;
        }

        if (enemy.body.blocked.left) {
            enemy.direction = 1;
            enemy.body.velocity.x = 100;
        } else if (enemy.body.blocked.right) {
            enemy.direction = -1;
            enemy.body.velocity.x = -100;
        }
    });

    // 清理超出边界的子弹
    bullets.children.entries.forEach(bullet => {
        if (bullet.active && (bullet.x < 0 || bullet.x > 800)) {
            bullet.destroy();
        }
    });

    // 更新生命值显示
    scoreText.setText('分数: ' + score + ' | 生命: ' + player.health);
}

function spawnEnemy(x, y) {
    const enemy = enemies.create(x, y, 'enemy');
    enemy.setBounce(0.2);
    enemy.setCollideWorldBounds(true);
    enemy.setScale(0.8);
    enemy.direction = Phaser.Math.Between(0, 1) === 0 ? -1 : 1;
    enemy.body.velocity.x = enemy.direction * 100;
}

function shoot() {
    const bullet = bullets.get(player.x, player.y);
    if (bullet) {
        bullet.setActive(true);
        bullet.setVisible(true);
        bullet.setScale(0.5);
        bullet.body.allowGravity = false;

        const direction = player.flipX ? -1 : 1;
        bullet.setVelocityX(direction * 500);

        sounds.shoot.play();
    }
}

function hitEnemy(bullet, enemy) {
    bullet.destroy();
    enemy.destroy();

    sounds.explosion.play();

    score += 10;
    scoreText.setText('分数: ' + score + ' | 生命: ' + player.health);
}

function collectCoin(player, coin) {
    coin.destroy();

    sounds.coin.play();

    score += 5;
    scoreText.setText('分数: ' + score + ' | 生命: ' + player.health);
}

function hitPlayer(player, enemy) {
    sounds.hurt.play();

    player.health -= 1;

    enemy.destroy();

    player.setTint(0xff0000);
    this.time.delayedCall(200, () => {
        player.clearTint();
    });

    if (player.health <= 0) {
        gameOver = true;
        player.setTint(0xff0000);
        player.setVelocity(0, 0);
        this.gameOverText.setText('游戏结束！\n最终分数: ' + score);

        this.time.delayedCall(3000, () => {
            this.scene.restart();
            gameOver = false;
            score = 0;
            player.health = 3;
        });
    }
}

function createTouchControls() {
    const buttonSize = 60;
    const buttonAlpha = 0.6;
    const buttonColor = 0x4a90e2;

    // 左移动按钮
    const leftBtn = this.add.circle(80, 520, buttonSize / 2, buttonColor, buttonAlpha)
        .setInteractive()
        .setScrollFactor(0)
        .setDepth(100);

    this.add.text(80, 520, '←', {
        fontSize: '32px',
        fill: '#fff'
    }).setOrigin(0.5).setScrollFactor(0).setDepth(101);

    leftBtn.on('pointerdown', () => {
        touchControls.left = true;
    });
    leftBtn.on('pointerup', () => {
        touchControls.left = false;
    });
    leftBtn.on('pointerout', () => {
        touchControls.left = false;
    });

    // 右移动按钮
    const rightBtn = this.add.circle(180, 520, buttonSize / 2, buttonColor, buttonAlpha)
        .setInteractive()
        .setScrollFactor(0)
        .setDepth(100);

    this.add.text(180, 520, '→', {
        fontSize: '32px',
        fill: '#fff'
    }).setOrigin(0.5).setScrollFactor(0).setDepth(101);

    rightBtn.on('pointerdown', () => {
        touchControls.right = true;
    });
    rightBtn.on('pointerup', () => {
        touchControls.right = false;
    });
    rightBtn.on('pointerout', () => {
        touchControls.right = false;
    });

    // 跳跃按钮
    const jumpBtn = this.add.circle(620, 520, buttonSize / 2, 0xe74c3c, buttonAlpha)
        .setInteractive()
        .setScrollFactor(0)
        .setDepth(100);

    this.add.text(620, 520, '跳', {
        fontSize: '24px',
        fill: '#fff',
        fontFamily: 'Arial'
    }).setOrigin(0.5).setScrollFactor(0).setDepth(101);

    jumpBtn.on('pointerdown', () => {
        touchControls.jump = true;
    });

    // 射击按钮
    const shootBtn = this.add.circle(720, 520, buttonSize / 2, 0xf39c12, buttonAlpha)
        .setInteractive()
        .setScrollFactor(0)
        .setDepth(100);

    this.add.text(720, 520, '射', {
        fontSize: '24px',
        fill: '#fff',
        fontFamily: 'Arial'
    }).setOrigin(0.5).setScrollFactor(0).setDepth(101);

    shootBtn.on('pointerdown', () => {
        touchControls.shoot = true;
    });
}