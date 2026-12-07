/** Toggle sections here. Sample content is always explicitly labelled in the UI. */
export const HOME_COMMUNITY = {
 showStatistics: false,
 showReviews: false,
 dataSource: 'sample' as 'sample' | 'live',
};
export const HOME_SAMPLE_STATS = [
 {key:'salons',value:24},
 {key:'appointments',value:320},
 {key:'cities',value:4},
 {key:'staff',value:56},
] as const;
export const HOME_SAMPLE_REVIEWS = [
 {id:'sample-1',rating:5,nameKey:'ownerBlocks.sampleName0',textKey:'ownerBlocks.sampleText0'},
 {id:'sample-2',rating:4,nameKey:'ownerBlocks.sampleName1',textKey:'ownerBlocks.sampleText1'},
 {id:'sample-3',rating:5,nameKey:'ownerBlocks.sampleName2',textKey:'ownerBlocks.sampleText2'},
] as const;
