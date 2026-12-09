<?php

namespace Database\Seeders;

use App\Enums\ResponseType;
use App\Enums\UserRole;
use App\Enums\VisualExperience;
use App\Models\Activity;
use App\Models\Assignment;
use App\Models\ChildProfile;
use App\Models\Organization;
use App\Models\ProfessionalAssignment;
use App\Models\User;
use App\Services\ActivityVersioningService;
use Illuminate\Database\Seeder;

/**
 * Fictional demo content only — never run against production (guarded by
 * APP_ALLOW_DEMO_SEEDING; see docs/demo-content.md).
 */
class DemoDataSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('local', 'testing') && ! config('app.allow_demo_seeding')) {
            $this->command?->error('Seeding de demonstração bloqueado fora de ambiente local (ver APP_ALLOW_DEMO_SEEDING).');

            return;
        }

        $org = Organization::query()->firstOrCreate(
            ['slug' => 'academia-aet-demo'],
            ['name' => 'Academia AET (Demonstração)', 'timezone' => 'Europe/Lisbon'],
        );

        $admin = User::query()->firstOrCreate(
            ['email' => 'admin@academia-aet.test'],
            ['organization_id' => $org->id, 'role' => UserRole::Admin, 'name' => 'Admin Demonstração', 'password' => bcrypt('password')],
        );

        $professional = User::query()->firstOrCreate(
            ['email' => 'terapeuta@academia-aet.test'],
            ['organization_id' => $org->id, 'role' => UserRole::Professional, 'name' => 'Terapeuta Demonstração', 'password' => bcrypt('password')],
        );

        $children = collect([
            ['first_name' => 'Matilde', 'preferred_name' => null, 'birth_date' => now()->subYears(5)],
            ['first_name' => 'Rodrigo', 'preferred_name' => null, 'birth_date' => now()->subYears(10)],
            ['first_name' => 'Beatriz', 'preferred_name' => 'Bia', 'birth_date' => now()->subYears(16)],
        ])->map(function ($data) use ($org) {
            return ChildProfile::query()->firstOrCreate(
                ['organization_id' => $org->id, 'first_name' => $data['first_name']],
                [
                    'preferred_name' => $data['preferred_name'],
                    'birth_date' => $data['birth_date'],
                    'visual_experience' => VisualExperience::suggestedFor($data['birth_date']->age),
                    'status' => 'active',
                    'is_demo' => true,
                ],
            );
        });

        foreach ($children as $child) {
            ProfessionalAssignment::query()->firstOrCreate([
                'child_profile_id' => $child->id,
                'user_id' => $professional->id,
                'active' => true,
            ], [
                'assigned_by_user_id' => $admin->id,
                'started_at' => now(),
            ]);
        }

        $activity = Activity::query()->firstOrCreate(
            ['organization_id' => $org->id, 'title' => 'Reconhecer emoções — demonstração'],
            [
                'description' => 'Atividade de demonstração para reconhecimento de emoções básicas.',
                'category' => 'emocional',
                'area' => 'comunicação',
                'difficulty' => 'facil',
                'status' => 'draft',
                'created_by_user_id' => $professional->id,
                'is_demo' => true,
            ],
        );

        if ($activity->wasRecentlyCreated) {
            $versioning = app(ActivityVersioningService::class);

            $version = $versioning->createInitialVersion(
                $activity,
                $professional,
                $activity->title,
                'Observe a imagem e responda à pergunta. Pode repetir sempre que precisar.',
                'Correção automática nas escolhas; registo qualitativo nas restantes.',
                [
                    [
                        'title' => 'Como está a criança na imagem?',
                        'body' => 'Escolha a opção que descreve melhor a expressão.',
                        'response_type' => ResponseType::SingleChoice->value,
                        'response_config' => ['options' => ['Feliz', 'Triste', 'Zangado'], 'correct' => 'Feliz'],
                    ],
                    [
                        'title' => 'Diga por palavras suas',
                        'body' => 'Explique como soube a resposta.',
                        'response_type' => ResponseType::ShortText->value,
                    ],
                    [
                        'title' => 'Repita a palavra "feliz"',
                        'body' => 'Ouça o áudio e grave-se a repetir a palavra.',
                        'response_type' => ResponseType::VoiceRecording->value,
                    ],
                ],
            );

            $versioning->publish($version);
        }

        // Assigned to all three so every visual experience has something to
        // demonstrate out of the box.
        if ($activity->fresh()->current_version_id) {
            foreach ($children as $child) {
                Assignment::query()->firstOrCreate([
                    'child_profile_id' => $child->id,
                    'activity_version_id' => $activity->fresh()->current_version_id,
                ], [
                    'assigned_by_user_id' => $professional->id,
                    'status' => 'assigned',
                ]);
            }
        }

        $this->seedWordGame($org, $professional, $children);
        $this->seedNumberMatch($org, $professional, $children);
        $this->seedFirstLetter($org, $professional, $children);
        $this->seedSpellingFix($org, $professional, $children);

        $this->command?->info('Dados de demonstração criados. Login: admin@academia-aet.test / terapeuta@academia-aet.test (password: password)');
    }

    /**
     * The "Organiza as letras" word game: everyday words, each step one
     * scrambled word, assigned to every demo child.
     *
     * @param  iterable<ChildProfile>  $children
     */
    private function seedWordGame(Organization $org, User $professional, iterable $children): void
    {
        $words = [
            ['osru', ['urso']], ['toga', ['gato']], ['voso', ['ovos']], ['labo', ['bola']],
            ['mçaã', ['maçã']], ['bcoa', ['boca', 'cabo']], ['lave', ['vela', 'leva']], ['lmaa', ['lama', 'mala']],
            ['edmo', ['medo']], ['efast', ['festa']], ['alu', ['lua']], ['posa', ['sopa', 'sapo']],
            ['xepei', ['peixe']], ['erovrá', ['árvore']], ['taehoolcc', ['chocolate']], ['ásmcara', ['máscara']],
            ['hlooce', ['coelho']], ['joan', ['anjo']], ['cenaat', ['caneta']], ['torap', ['prato']],
            ['laco', ['cola']], ['otssec', ['cestos']], ['racor', ['carro']], ['tasopa', ['sapato']],
        ];

        $this->seedGameActivity(
            $org, $professional, $children,
            'Organiza as letras — demonstração',
            'Jogo de palavras: arrastar as letras baralhadas para formar a palavra.',
            'Organiza as letras para formar palavras! Arrasta cada letra para os quadrados de baixo.',
            'Correção automática. Algumas letras formam mais do que uma palavra e ambas contam como certas.',
            array_map(fn (array $w, int $i) => [
                'title' => 'Palavra '.($i + 1),
                'body' => 'Organiza as letras para formar uma palavra.',
                'response_type' => ResponseType::WordScramble->value,
                'response_config' => ['letters' => mb_str_split($w[0]), 'correct' => $w[1]],
            ], $words, array_keys($words)),
        );
    }

    /**
     * "Associa o número": one step per word, two drawings of fifteen numbers.
     *
     * @param  iterable<ChildProfile>  $children
     */
    private function seedNumberMatch(Organization $org, User $professional, iterable $children): void
    {
        $scenes = [
            'tree_house' => ['escadas', 'árvore', 'relva', 'folhas', 'pistola', 'água', 'boné', 'cerca', 'ténis', 'camisola', 'madeira', 'janela', 'calções', 'corda', 'casa'],
            'playground' => ['telhado', 'nuvem', 'banco', 'bandeira', 'madeira', 'escorrega', 'menina', 'árvore', 'menino', 'escadas', 'sentado', 'erva', 'sapato', 'subir', 'corda'],
        ];
        $steps = [];

        foreach ($scenes as $scene => $words) {
            foreach ($words as $i => $word) {
                $steps[] = [
                    'title' => 'Procura o número',
                    'body' => 'Associa o número da imagem à palavra «'.$word.'».',
                    'response_type' => ResponseType::NumberMatch->value,
                    'response_config' => ['scene' => $scene, 'prompt' => $word, 'correct' => [(string) ($i + 1)]],
                ];
            }
        }

        $this->seedGameActivity(
            $org, $professional, $children,
            'Associa o número à palavra — demonstração',
            'Jogo de leitura: encontrar na imagem o número que corresponde a cada palavra.',
            'Associa o número da imagem à palavra escrita! Toca no número certo.',
            'Correção automática; a criança vê o visto ou a cruz de imediato e pode tentar outra vez.',
            $steps,
        );
    }

    /**
     * "Primeira letra": one picture per step, the child picks the initial.
     *
     * @param  iterable<ChildProfile>  $children
     */
    private function seedFirstLetter(Organization $org, User $professional, iterable $children): void
    {
        $items = [
            ['🐸', 'rã'], ['🖌️', 'tinta'], ['✏️', 'lápis'], ['🏐', 'bola'], ['🐷', 'porco'], ['🐱', 'gato'],
            ['🐴', 'cavalo'], ['🐬', 'golfinho'], ['✂️', 'tesoura'], ['⭐', 'estrela'], ['🐝', 'abelha'], ['✋', 'mão'],
            ['🦋', 'borboleta'], ['🍄', 'cogumelo'], ['🐊', 'crocodilo'], ['🧑‍🚀', 'astronauta'], ['🦛', 'hipopótamo'], ['🦏', 'rinoceronte'],
            ['🦜', 'papagaio'], ['🌻', 'girassol'], ['🐍', 'cobra'], ['🦕', 'dinossauro'], ['🐢', 'tartaruga'], ['🐘', 'elefante'],
        ];

        $this->seedGameActivity(
            $org, $professional, $children,
            'Primeira letra — demonstração',
            'Jogo de leitura e escrita: escrever a primeira letra da palavra de cada imagem.',
            'Escreve a primeira letra da palavra de cada imagem!',
            'Correção automática; só conta a letra inicial (sem acentos).',
            array_map(fn (array $it, int $i) => [
                'title' => 'Imagem '.($i + 1),
                'body' => 'Qual é a primeira letra da palavra desta imagem?',
                'response_type' => ResponseType::FirstLetter->value,
                'response_config' => ['picture' => $it[0], 'correct' => [mb_substr($it[1], 0, 1)]],
            ], $items, array_keys($items)),
        );
    }

    /**
     * "Ajuda a Júlia": misspelled words to circle and correct.
     *
     * @param  iterable<ChildProfile>  $children
     */
    private function seedSpellingFix(Organization $org, User $professional, iterable $children): void
    {
        // [misspelled, correct, accepted sets of wrong positions (0-based)]
        $words = [
            ['prota', 'porta', [[1, 2]]], ['calsas', 'calças', [[3]]], ['fexta', 'festa', [[2]]], ['massã', 'maçã', [[2, 3]]],
            ['balissa', 'baliza', [[4, 5], [4], [5]]], ['tasa', 'taça', [[2]]], ['circro', 'circo', [[4], [5]]], ['meza', 'mesa', [[2]]],
            ['ilefante', 'elefante', [[0]]], ['rossa', 'rosa', [[2], [3]]], ['senoura', 'cenoura', [[0]]], ['bolaja', 'bolacha', [[4]]],
        ];

        $this->seedGameActivity(
            $org, $professional, $children,
            'Ajuda a Júlia — demonstração',
            'Jogo de ortografia: rodear as letras erradas e escrever a palavra certa.',
            'A Júlia precisa da tua ajuda! As palavras estão mal escritas. Rodeia os erros e corrige as palavras!',
            'Correção automática: conta como certa quando as letras rodeadas e a palavra escrita estão corretas.',
            array_map(fn (array $w, int $i) => [
                'title' => 'Palavra '.($i + 1),
                'body' => 'Rodeia os erros e escreve a palavra certa.',
                'response_type' => ResponseType::SpellingFix->value,
                'response_config' => ['misspelled' => $w[0], 'correct' => [$w[1]], 'errors' => $w[2]],
            ], $words, array_keys($words)),
        );
    }

    /**
     * Creates (once) a published demo game activity and assigns it to every
     * demo child.
     *
     * @param  iterable<ChildProfile>  $children
     * @param  array<int, array<string, mixed>>  $steps
     */
    private function seedGameActivity(Organization $org, User $professional, iterable $children, string $title, string $description, string $instructions, string $criteria, array $steps): void
    {
        $activity = Activity::query()->firstOrCreate(
            ['organization_id' => $org->id, 'title' => $title],
            [
                'description' => $description,
                'category' => 'linguagem',
                'area' => 'leitura e escrita',
                'difficulty' => 'facil',
                'status' => 'draft',
                'created_by_user_id' => $professional->id,
                'is_demo' => true,
            ],
        );

        if ($activity->wasRecentlyCreated) {
            $versioning = app(ActivityVersioningService::class);
            $version = $versioning->createInitialVersion($activity, $professional, $activity->title, $instructions, $criteria, $steps);
            $versioning->publish($version);
        }

        $versionId = $activity->fresh()->current_version_id;

        foreach ($children as $child) {
            Assignment::query()->firstOrCreate(
                ['child_profile_id' => $child->id, 'activity_version_id' => $versionId],
                ['assigned_by_user_id' => $professional->id, 'status' => 'assigned'],
            );
        }
    }
}
