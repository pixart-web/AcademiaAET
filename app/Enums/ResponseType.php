<?php

namespace App\Enums;

enum ResponseType: string
{
    case SingleChoice = 'single_choice';
    case MultipleChoice = 'multiple_choice';
    case ShortText = 'short_text';
    case Drawing = 'drawing';
    case VoiceRecording = 'voice_recording';
    case VideoRecording = 'video_recording';
    case CompletionConfirmation = 'completion_confirmation';
    case WordScramble = 'word_scramble';
    case NumberMatch = 'number_match';
    case FirstLetter = 'first_letter';
    case SpellingFix = 'spelling_fix';

    public function isRecording(): bool
    {
        return in_array($this, [self::VoiceRecording, self::VideoRecording], true);
    }

    public function isAutoScorable(): bool
    {
        return in_array($this, [self::SingleChoice, self::MultipleChoice, ...self::gameTypes()], true);
    }

    /**
     * The word-game types: one item per step, checked by the server, with the
     * child seeing the tick or red cross straight away.
     *
     * @return array<int, self>
     */
    public static function gameTypes(): array
    {
        return [self::WordScramble, self::NumberMatch, self::FirstLetter, self::SpellingFix];
    }

    /** Whether the child sees right/wrong straight after answering (the games' tick or cross). */
    public function hasInstantFeedback(): bool
    {
        return in_array($this, self::gameTypes(), true);
    }
}
