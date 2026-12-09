<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Who an activity is meant for: an age band, a diagnosis tag or one child.
 * Organisational only for now — it does not assign anything to anyone.
 */
#[Fillable(['activity_id', 'kind', 'age_min', 'age_max', 'label', 'child_profile_id', 'created_by_user_id'])]
class ActivityAudience extends Model
{
    public const KIND_AGE_BAND = 'age_band';

    public const KIND_DIAGNOSIS = 'diagnosis';

    public const KIND_CHILD = 'child';

    public function activity(): BelongsTo
    {
        return $this->belongsTo(Activity::class);
    }

    public function childProfile(): BelongsTo
    {
        return $this->belongsTo(ChildProfile::class);
    }
}
