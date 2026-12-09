<?php

namespace App\Services;

use App\Enums\ResponseType;
use App\Models\ActivityStep;
use Illuminate\Validation\ValidationException;

/**
 * Per-type validation and scoring for the seven response types, shared by
 * every caller that persists a step response (web + API, both go through
 * AttemptService::saveStep). Never trusts the shape the client sent —
 * choice answers are checked against the step's own configured option set,
 * never against whatever the request happened to include.
 */
class StepResponseValidator
{
    private const MAX_SHORT_TEXT_LENGTH = 5000;

    /**
     * @return array{value: mixed, is_correct: bool|null}
     */
    public function validateValue(ActivityStep $step, mixed $value): array
    {
        return match ($step->response_type) {
            ResponseType::SingleChoice => $this->validateSingleChoice($step, $value),
            ResponseType::MultipleChoice => $this->validateMultipleChoice($step, $value),
            ResponseType::ShortText => $this->validateShortText($step, $value),
            ResponseType::CompletionConfirmation => $this->validateCompletionConfirmation($step, $value),
            ResponseType::WordScramble => $this->validateWordScramble($step, $value),
            ResponseType::NumberMatch => $this->validateNumberMatch($step, $value),
            ResponseType::FirstLetter => $this->validateFirstLetter($step, $value),
            ResponseType::SpellingFix => $this->validateSpellingFix($step, $value),
            default => throw new \LogicException("validateValue() does not handle file-based response type {$step->response_type->value}."),
        };
    }

    private function validateSingleChoice(ActivityStep $step, mixed $value): array
    {
        $options = $step->options();

        if ($value === null || $value === '') {
            $this->rejectIfRequired($step, 'Escolhe uma opção.');

            return ['value' => null, 'is_correct' => null];
        }

        if (! is_string($value) || ! in_array($value, $options, true)) {
            throw ValidationException::withMessages(['value' => 'Opção inválida.']);
        }

        $correct = $step->correctAnswers();

        return ['value' => $value, 'is_correct' => $correct === [] ? null : in_array($value, $correct, true)];
    }

    private function validateMultipleChoice(ActivityStep $step, mixed $value): array
    {
        $options = $step->options();

        if ($value === null) {
            $value = [];
        }

        if (! is_array($value)) {
            throw ValidationException::withMessages(['value' => 'Resposta inválida.']);
        }

        $value = array_values(array_map('strval', $value));

        if (count($value) !== count(array_unique($value))) {
            throw ValidationException::withMessages(['value' => 'Opções repetidas.']);
        }

        foreach ($value as $option) {
            if (! in_array($option, $options, true)) {
                throw ValidationException::withMessages(['value' => 'Opção inválida.']);
            }
        }

        if ($value === []) {
            $this->rejectIfRequired($step, 'Escolhe pelo menos uma opção.');

            return ['value' => null, 'is_correct' => null];
        }

        $correct = $step->correctAnswers();
        // Set comparison, order-independent — sorted copies compared as
        // arrays rather than the raw `==`, which is positional for lists.
        $sortedValue = $value;
        sort($sortedValue);
        $sortedCorrect = $correct;
        sort($sortedCorrect);

        return ['value' => $value, 'is_correct' => $correct === [] ? null : $sortedValue === $sortedCorrect];
    }

    private function validateShortText(ActivityStep $step, mixed $value): array
    {
        $text = is_string($value) ? trim($value) : '';

        if ($text === '') {
            $this->rejectIfRequired($step, 'Escreve uma resposta.');

            return ['value' => null, 'is_correct' => null];
        }

        $maxLength = (int) ($step->response_config['max_length'] ?? self::MAX_SHORT_TEXT_LENGTH);

        if (mb_strlen($text) > $maxLength) {
            throw ValidationException::withMessages(['value' => "Resposta demasiado longa (máximo {$maxLength} caracteres)."]);
        }

        return ['value' => $text, 'is_correct' => null];
    }

    private function validateCompletionConfirmation(ActivityStep $step, mixed $value): array
    {
        if ($value === null || $value === false || $value === 'false') {
            $this->rejectIfRequired($step, 'Confirma que terminaste.');

            return ['value' => null, 'is_correct' => null];
        }

        if ($value !== true && $value !== 'true' && $value !== 1 && $value !== '1') {
            throw ValidationException::withMessages(['value' => 'Valor inválido.']);
        }

        return ['value' => true, 'is_correct' => null];
    }

    /**
     * The child may only submit an arrangement of exactly the step's own
     * letters — never an arbitrary word typed into the request. Correct when
     * it matches any of the accepted words (some letter sets form more than
     * one real word, e.g. "boca" and "cabo").
     */
    private function validateWordScramble(ActivityStep $step, mixed $value): array
    {
        $word = is_string($value) ? mb_strtolower(trim($value)) : '';

        if ($word === '') {
            $this->rejectIfRequired($step, 'Organiza as letras.');

            return ['value' => null, 'is_correct' => null];
        }

        $given = mb_str_split($word);
        $letters = $step->letters();
        sort($given);
        sort($letters);

        if ($given !== $letters) {
            throw ValidationException::withMessages(['value' => 'Usa exatamente as letras dadas.']);
        }

        $accepted = array_map(fn ($w) => mb_strtolower($w), $step->correctAnswers());

        return ['value' => $word, 'is_correct' => $accepted === [] ? null : in_array($word, $accepted, true)];
    }

    /**
     * "Associa o número": the child picks the number in the picture that
     * belongs to the word. Only a plain 1–2 digit number is accepted.
     */
    private function validateNumberMatch(ActivityStep $step, mixed $value): array
    {
        if ($value === null || $value === '') {
            $this->rejectIfRequired($step, 'Escolhe um número.');

            return ['value' => null, 'is_correct' => null];
        }

        if ((! is_string($value) && ! is_int($value)) || ! preg_match('/^\d{1,2}$/', (string) $value)) {
            throw ValidationException::withMessages(['value' => 'Número inválido.']);
        }

        $number = (string) (int) $value;
        $correct = array_map(fn ($c) => (string) (int) $c, $step->correctAnswers());

        return ['value' => $number, 'is_correct' => $correct === [] ? null : in_array($number, $correct, true)];
    }

    /** "Primeira letra": one letter a–z (accents are not part of an initial). */
    private function validateFirstLetter(ActivityStep $step, mixed $value): array
    {
        if ($value === null || $value === '') {
            $this->rejectIfRequired($step, 'Escolhe uma letra.');

            return ['value' => null, 'is_correct' => null];
        }

        $letter = is_string($value) ? mb_strtolower(trim($value)) : '';

        if (! preg_match('/^[a-z]$/', $letter)) {
            throw ValidationException::withMessages(['value' => 'Escolhe uma letra de A a Z.']);
        }

        $correct = array_map(fn ($c) => mb_strtolower($c), $step->correctAnswers());

        return ['value' => $letter, 'is_correct' => $correct === [] ? null : in_array($letter, $correct, true)];
    }

    /**
     * "Ajuda a Júlia": the child circles the wrong letters and writes the
     * corrected word. Right only when both the circled positions match one of
     * the configured error sets and the word is an accepted one.
     */
    private function validateSpellingFix(ActivityStep $step, mixed $value): array
    {
        if ($value === null || $value === '' || $value === []) {
            $this->rejectIfRequired($step, 'Corrige a palavra.');

            return ['value' => null, 'is_correct' => null];
        }

        if (! is_array($value) || ! is_array($value['circled'] ?? null) || ! is_string($value['word'] ?? null)) {
            throw ValidationException::withMessages(['value' => 'Resposta inválida.']);
        }

        $length = mb_strlen((string) ($step->response_config['misspelled'] ?? ''));
        $circled = [];

        foreach ($value['circled'] as $position) {
            if (! (is_int($position) || (is_string($position) && ctype_digit($position))) || (int) $position >= $length) {
                throw ValidationException::withMessages(['value' => 'Letra inválida.']);
            }
            $circled[] = (int) $position;
        }

        $circled = array_values(array_unique($circled));
        sort($circled);
        $word = mb_strtolower(trim($value['word']));

        if ($word === '' || mb_strlen($word) > 40) {
            throw ValidationException::withMessages(['value' => 'Escreve a palavra certa.']);
        }

        $accepted = array_map(fn ($w) => mb_strtolower($w), $step->correctAnswers());
        $groups = $step->errorGroups();

        $circledRight = $groups === [] || collect($groups)->contains(function (array $group) use ($circled) {
            sort($group);

            return array_values(array_unique($group)) === $circled;
        });

        return [
            'value' => ['circled' => $circled, 'word' => $word],
            'is_correct' => $accepted === [] ? null : ($circledRight && in_array($word, $accepted, true)),
        ];
    }

    private function rejectIfRequired(ActivityStep $step, string $message): void
    {
        if ($step->isRequired()) {
            throw ValidationException::withMessages(['value' => $message]);
        }
    }
}
