import {useEffect,useRef} from 'react';
import {LexicalComposer} from '@lexical/react/LexicalComposer';
import {useLexicalComposerContext} from '@lexical/react/LexicalComposerContext';
import {RichTextPlugin} from '@lexical/react/LexicalRichTextPlugin';
import {ContentEditable} from '@lexical/react/LexicalContentEditable';
import {HistoryPlugin} from '@lexical/react/LexicalHistoryPlugin';
import {OnChangePlugin} from '@lexical/react/LexicalOnChangePlugin';
import {LexicalErrorBoundary} from '@lexical/react/LexicalErrorBoundary';
import {$createParagraphNode,$createTextNode,$getRoot,$getSelection,$isRangeSelection,$isElementNode,$isTextNode,$isLineBreakNode,COMMAND_PRIORITY_HIGH,FORMAT_TEXT_COMMAND,PASTE_COMMAND,type LexicalNode,type EditorState} from 'lexical';
import {clipboardScript,parseScript,spans} from './formatting';

function paragraphs(value:string){
  const formatted=parseScript(value);let offset=0;
  return formatted.plain.split('\n').map(line=>{
    const paragraph=$createParagraphNode();
    for(const part of spans(formatted,offset,offset+line.length)){
      const text=$createTextNode(part.text);if(part.bold)text.toggleFormat('bold');paragraph.append(text);
    }
    offset+=line.length+1;return paragraph;
  });
}
function inline(node:LexicalNode):Array<{text:string;bold:boolean}>{
  if($isTextNode(node))return [{text:node.getTextContent(),bold:node.hasFormat('bold')}];
  if($isLineBreakNode(node))return [{text:'\n',bold:false}];
  return $isElementNode(node)?node.getChildren().flatMap(inline):[];
}
function serialize(state:EditorState){
  return state.read(()=>$getRoot().getChildren().map(paragraph=>{
    let text='',bold=false;
    for(const node of inline(paragraph)){
      const next=node.bold;if(next!==bold){text+='**';bold=next;}text+=node.text;
    }
    return text+(bold?'**':'');
  }).join('\n'));
}
function Editing({value,onChange,disabled}:{value:string;onChange:(value:string)=>void;disabled:boolean}){
  const [editor]=useLexicalComposerContext(),emitted=useRef(value);
  useEffect(()=>{editor.setEditable(!disabled);},[disabled,editor]);
  useEffect(()=>{if(value!==emitted.current){emitted.current=value;editor.update(()=>{$getRoot().clear().append(...paragraphs(value));},{tag:'external-load'});}},[value,editor]);
  useEffect(()=>editor.registerCommand(PASTE_COMMAND,event=>{
    if(!(event instanceof ClipboardEvent)||!event.clipboardData)return false;
    event.preventDefault();const data=event.clipboardData,selection=$getSelection();
    if($isRangeSelection(selection))selection.insertNodes(paragraphs(clipboardScript(data.getData('text/html'),data.getData('text/plain'))));
    return true;
  },COMMAND_PRIORITY_HIGH),[editor]);
  return <><div className="editor-format"><button aria-label="Chữ đậm (Ctrl+B)" disabled={disabled} onMouseDown={event=>event.preventDefault()} onClick={()=>editor.dispatchCommand(FORMAT_TEXT_COMMAND,'bold')}><strong>B</strong></button><span>Chữ đậm · Ctrl+B · Tự lưu</span></div>
    <RichTextPlugin contentEditable={<ContentEditable className="script-editor" aria-label="Nội dung kịch bản" aria-multiline="true"/>} ErrorBoundary={LexicalErrorBoundary}/>
    <HistoryPlugin/><OnChangePlugin ignoreSelectionChange onChange={(state,_editor,tags)=>{
      if(tags.has('external-load'))return;const next=serialize(state);if(next!==emitted.current){emitted.current=next;onChange(next);}
    }}/></>;
}
export function ScriptEditor({value,onChange,disabled=false}:{value:string;onChange:(value:string)=>void;disabled?:boolean}){
  return <LexicalComposer initialConfig={{namespace:'SuperPrompterScript',editable:!disabled,theme:{text:{bold:'editor-bold'}},onError:error=>{throw error;},editorState:()=>{$getRoot().append(...paragraphs(value));}}}>
    <Editing value={value} onChange={onChange} disabled={disabled}/>
  </LexicalComposer>;
}
